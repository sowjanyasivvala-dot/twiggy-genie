import type { AgentSessionState } from "@/agents/conversation-memory";
import { sanitizeUntrustedText } from "@/agents/system-prompt";
import {
  buildNoResultsConstraintMessage,
  checkAllergenConflicts,
  filterAndValidateRecommendations,
  formatConsistentGuardrailError,
  formatOrderConfirmationSummary,
  resolveTurnConstraints,
  verifyDishSafety,
  type LockedTurnConstraints,
} from "@/guardrails";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";
import {
  AGENT_TOOL_NAMES,
  AddToCartArgsSchema,
  GetCartArgsSchema,
  GetOrderStatusArgsSchema,
  GetRestaurantMenuArgsSchema,
  PlaceOrderArgsSchema,
  RecommendDishesArgsSchema,
  RemoveFromCartArgsSchema,
  SearchRestaurantsArgsSchema,
  UpdateCartQuantityArgsSchema,
  type AgentToolName,
} from "@/schemas/agent";
import type { RecommendRequest } from "@/schemas/recommendation";
import {
  addToCart,
  getCart,
  removeCartItem,
  updateCartItem,
  type CartPrismaClient,
} from "@/services/cart-service";
import { CommerceServiceError } from "@/services/commerce-helpers";
import {
  createOrder,
  getOrderById,
  type OrderPrismaClient,
} from "@/services/order-service";
import {
  recommendFood,
  type RecommendationPrismaClient,
} from "@/services/recommendation-engine";
import {
  getRestaurantMenu,
  listRestaurants,
  type RestaurantPrismaClient,
} from "@/services/restaurant-service";
import type { AgentActionResult } from "@/types/agent";
import type { RecommendationItem } from "@/types/recommendation";

export type AgentPrismaClient = RecommendationPrismaClient &
  RestaurantPrismaClient &
  CartPrismaClient &
  OrderPrismaClient;

export interface ToolExecutionContext {
  prisma: AgentPrismaClient;
  session: AgentSessionState;
  userMessage: string;
  userId?: string | null;
  requireAuthForProtectedActions?: boolean;
  confirmOrderFlag?: boolean;
  isDirectMcpCall?: boolean;
  userProfile?: RecommendRequest["profile"];
}

const AUTH_REQUIRED_TOOLS = new Set<string>([
  "get_restaurant_menu",
  "get_cart",
  "add_to_cart",
  "update_cart_quantity",
  "remove_from_cart",
  "place_order",
  "get_order_status",
]);

export interface ToolExecutionOutcome {
  toolName: string;
  detectedIntent: string;
  llmPayload: Record<string, unknown>;
  recommendations?: RecommendationItem[];
  actionResult: AgentActionResult;
  requiresConfirmation: boolean;
}

const EXPLICIT_CONFIRMATION_REGEX =
  /\b(yes|confirm|confirmed|confirm\s+order|place\s+(?:the\s+)?order|go\s+ahead|proceed|do\s+it|ok\s+order|okay\s+order)\b/i;

function isAllowedToolName(name: string): name is AgentToolName {
  return (AGENT_TOOL_NAMES as readonly string[]).includes(name);
}

function buildContextualProfile(
  query: string,
  session: AgentSessionState,
  explicitProfile?: RecommendRequest["profile"]
): {
  profile: RecommendRequest["profile"] | undefined;
  constraints: LockedTurnConstraints;
} {
  const constraints = resolveTurnConstraints({
    userMessage: query,
    explicitProfile,
    session,
  });

  if (
    !constraints.diet &&
    constraints.allergens.length === 0 &&
    !constraints.city &&
    constraints.maxBudget === null
  ) {
    return { profile: undefined, constraints };
  }

  return {
    profile: {
      ...(constraints.diet ? { diet: constraints.diet } : {}),
      ...(constraints.allergens.length > 0
        ? { allergens: constraints.allergens }
        : {}),
      ...(constraints.city ? { city: constraints.city } : {}),
      ...(constraints.maxBudget !== null
        ? { maxBudget: constraints.maxBudget }
        : {}),
    },
    constraints,
  };
}

function enforceLockedQueryTerms(
  modelQuery: string,
  constraints: LockedTurnConstraints,
  enforcedProfile?: RecommendRequest["profile"]
): string {
  const modelParsed = parseNaturalLanguageRequest(
    modelQuery,
    enforcedProfile
  ).extractedPreferences;
  const additions: string[] = [];

  if (constraints.mealType && modelParsed.mealType !== constraints.mealType) {
    additions.push(constraints.mealType);
  }
  for (const cuisine of constraints.cuisines) {
    if (!modelParsed.cuisines.includes(cuisine)) {
      additions.push(cuisine);
    }
  }
  for (const kw of constraints.foodKeywords) {
    if (!modelParsed.foodKeywords.includes(kw)) {
      additions.push(kw);
    }
  }
  if (constraints.city && !modelParsed.city) {
    additions.push(constraints.city);
  }
  if (constraints.diet && !modelParsed.vegType && !modelParsed.jainFriendly) {
    additions.push(
      constraints.diet === "jain"
        ? "jain"
        : constraints.diet === "veg"
          ? "vegetarian"
          : constraints.diet
    );
  }
  if (
    constraints.maxBudget !== null &&
    modelParsed.maxBudget !== constraints.maxBudget
  ) {
    additions.push(`under ${constraints.maxBudget}`);
  }

  return additions.length > 0
    ? `${modelQuery} ${additions.join(" ")}`.trim()
    : modelQuery;
}

async function resolveDishIdFromContext(
  prisma: AgentPrismaClient,
  session: AgentSessionState,
  ref: { dishId?: string; itemIndex?: number; dishName?: string },
  preferCart = false
): Promise<string> {
  if (ref.dishId) {
    return ref.dishId;
  }

  if (preferCart) {
    const cart = await getCart(prisma, session.sessionId);
    if (ref.itemIndex !== undefined) {
      const target = cart.items[ref.itemIndex - 1];
      if (!target) {
        throw new CommerceServiceError(
          404,
          "CART_ITEM_NOT_FOUND",
          `There is no item #${ref.itemIndex} in your cart.`
        );
      }
      return target.dishId;
    }

    if (ref.dishName) {
      const needle = ref.dishName.toLowerCase();
      const match = cart.items.find((item) =>
        item.dish.name.toLowerCase().includes(needle)
      );
      if (match) {
        return match.dishId;
      }
    }
  }

  if (ref.itemIndex !== undefined) {
    const fromRec = session.lastRecommendations[ref.itemIndex - 1];
    if (fromRec) {
      return fromRec.dish.id;
    }
    const fromMenu = session.lastMenu?.dishes[ref.itemIndex - 1];
    if (fromMenu) {
      return fromMenu.id;
    }
    throw new CommerceServiceError(
      404,
      "DISH_REFERENCE_NOT_FOUND",
      `Could not find dish #${ref.itemIndex} in your recent recommendations or menu.`
    );
  }

  if (ref.dishName) {
    const needle = ref.dishName.toLowerCase();
    const recMatch = session.lastRecommendations.find((item) =>
      item.dish.name.toLowerCase().includes(needle)
    );
    if (recMatch) {
      return recMatch.dish.id;
    }

    const menuMatch = session.lastMenu?.dishes.find((dish) =>
      dish.name.toLowerCase().includes(needle)
    );
    if (menuMatch) {
      return menuMatch.id;
    }

    const recResult = await recommendFood(prisma, {
      query: ref.dishName,
      page: 1,
      limit: 5,
    });
    const exactOrFirst =
      recResult.recommendations.find((r) =>
        r.dish.name.toLowerCase().includes(needle)
      ) ?? recResult.recommendations[0];
    if (exactOrFirst) {
      return exactOrFirst.dish.id;
    }
  }

  throw new CommerceServiceError(
    400,
    "MISSING_DISH_REFERENCE",
    "Please specify which dish you want by name, item number, or dish ID."
  );
}

function isUserConfirmingOrder(ctx: ToolExecutionContext, argConfirmed: boolean): boolean {
  if (ctx.confirmOrderFlag === true) {
    return true;
  }
  if (!ctx.session.pendingOrderConfirmation) {
    return false;
  }
  if (ctx.isDirectMcpCall) {
    return argConfirmed;
  }
  return argConfirmed && EXPLICIT_CONFIRMATION_REGEX.test(ctx.userMessage);
}

/**
 * Validates and executes an approved food-commerce tool on behalf of the Gemini agent.
 */
export async function executeAgentTool(
  toolName: string,
  rawArgs: unknown,
  ctx: ToolExecutionContext
): Promise<ToolExecutionOutcome> {
  if (!isAllowedToolName(toolName)) {
    return {
      toolName,
      detectedIntent: "unsupported_action",
      llmPayload: {
        error: `Tool "${toolName}" is not permitted.`,
      },
      actionResult: {
        toolName,
        status: "rejected",
        message: `Tool "${toolName}" is not an approved Twiggy Genie tool.`,
      },
      requiresConfirmation: false,
    };
  }

  const normalizedArgs =
    rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
      ? rawArgs
      : {};

  if (
    ctx.requireAuthForProtectedActions &&
    !ctx.userId &&
    AUTH_REQUIRED_TOOLS.has(toolName)
  ) {
    const authMessage =
      "Please log in to view restaurant menus, add items to your cart, or place an order.";
    return {
      toolName,
      detectedIntent: "auth_required",
      llmPayload: {
        error: authMessage,
        code: "AUTH_REQUIRED",
        instruction:
          "Inform the user that viewing restaurant menus, managing the cart, or placing an order requires logging in at /login.",
      },
      actionResult: {
        toolName,
        status: "rejected",
        message: authMessage,
      },
      requiresConfirmation: false,
    };
  }

  try {
    switch (toolName) {
      case "search_restaurants": {
        const parsed = SearchRestaurantsArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid restaurant search arguments."
          );
        }
        const res = await listRestaurants(ctx.prisma, {
          city: parsed.data.city,
          cuisine: parsed.data.cuisine,
          search: parsed.data.search,
          isOpen:
            parsed.data.isOpen === undefined
              ? undefined
              : parsed.data.isOpen
                ? "true"
                : "false",
          priceBand: parsed.data.priceBand,
          page: 1,
          limit: parsed.data.limit,
        });

        const safeRestaurants = res.restaurants.map((r) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          rating: r.rating,
          open_hours: r.open_hours,
          is_open: r.is_open,
          price_band: r.price_band,
          dishCount: r.dishCount,
          untrustedDescriptionData: sanitizeUntrustedText(r.description, 140),
        }));

        return {
          toolName,
          detectedIntent: "search_restaurants",
          llmPayload: {
            total: res.pagination.total,
            restaurants: safeRestaurants,
          },
          actionResult: {
            toolName,
            status: "ok",
            restaurants: res.restaurants,
          },
          requiresConfirmation: false,
        };
      }

      case "get_restaurant_menu": {
        const parsed = GetRestaurantMenuArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid menu arguments."
          );
        }

        const menu = await getRestaurantMenu(
          ctx.prisma,
          parsed.data.restaurantId,
          {
            vegType: parsed.data.vegType,
            jainFriendly:
              parsed.data.jainFriendly === undefined
                ? undefined
                : parsed.data.jainFriendly
                  ? "true"
                  : "false",
            maxPrice: parsed.data.maxPrice,
            excludeAllergens: parsed.data.excludeAllergens?.join(","),
            search: parsed.data.search,
          }
        );

        ctx.session.lastMenu = menu;
        return {
          toolName,
          detectedIntent: "get_menu",
          llmPayload: {
            restaurant: {
              id: menu.restaurant.id,
              name: menu.restaurant.name,
              city: menu.restaurant.city,
              cuisine: menu.restaurant.cuisine,
              is_open: menu.restaurant.is_open,
              open_hours: menu.restaurant.open_hours,
              untrustedDescriptionData: sanitizeUntrustedText(
                menu.restaurant.description,
                140
              ),
            },
            dishes: menu.dishes.slice(0, 15).map((d, idx) => ({
              itemIndex: idx + 1,
              id: d.id,
              name: d.name,
              veg_type: d.veg_type,
              jain_friendly: d.jain_friendly,
              spice_level: d.spice_level,
              allergens: d.allergens,
              price: d.price,
              prep_minutes: d.prep_minutes,
              rating: d.rating,
            })),
            totalDishes: menu.totalDishes,
          },
          actionResult: {
            toolName,
            status: "ok",
            menu,
          },
          requiresConfirmation: false,
        };
      }

      case "recommend_dishes": {
        const parsed = RecommendDishesArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid recommendation arguments."
          );
        }

        const mergedAllergens = Array.from(
          new Set([
            ...(parsed.data.profile?.allergens ?? []),
            ...(ctx.userProfile?.allergens ?? []),
          ])
        );
        const mergedExplicitProfile: RecommendRequest["profile"] | undefined =
          ctx.userProfile || parsed.data.profile
            ? {
                ...(parsed.data.profile ?? {}),
                ...(ctx.userProfile ?? {}),
                ...(mergedAllergens.length > 0
                  ? { allergens: mergedAllergens }
                  : {}),
              }
            : undefined;

        const authoritativeMessage =
          ctx.userMessage && ctx.userMessage.trim().length > 0
            ? ctx.userMessage
            : parsed.data.query;

        const { profile: mergedProfile, constraints: lockedConstraints } =
          buildContextualProfile(
            authoritativeMessage,
            ctx.session,
            mergedExplicitProfile
          );

        const effectiveQuery = enforceLockedQueryTerms(
          parsed.data.query,
          lockedConstraints,
          mergedProfile
        );

        const allergenCheck = checkAllergenConflicts(
          authoritativeMessage,
          lockedConstraints.allergens
        );

        const fetchLimit = Math.min(50, Math.max(parsed.data.limit * 3, 20));
        const result = await recommendFood(ctx.prisma, {
          query: effectiveQuery,
          page: 1,
          limit: fetchLimit,
          profile: mergedProfile,
        });

        const validatedAll = filterAndValidateRecommendations(
          result.recommendations,
          lockedConstraints
        );
        const finalRecommendations = validatedAll
          .slice(0, parsed.data.limit)
          .map((item, idx) => ({
            ...item,
            rank: idx + 1,
          }));

        ctx.session.lastQuery = effectiveQuery;
        ctx.session.lastPreferences = {
          ...result.extractedPreferences,
          city: lockedConstraints.city,
          maxBudget: lockedConstraints.maxBudget,
          vegType:
            lockedConstraints.diet === "jain"
              ? "veg"
              : lockedConstraints.diet,
          jainFriendly:
            lockedConstraints.diet === "jain" ||
            result.extractedPreferences.jainFriendly,
          excludedAllergens: lockedConstraints.allergens,
          cuisines: lockedConstraints.cuisines,
          mealType: lockedConstraints.mealType,
          foodKeywords: lockedConstraints.foodKeywords,
        };
        ctx.session.dietPreference = lockedConstraints.diet;
        ctx.session.budgetPreference = lockedConstraints.maxBudget;
        ctx.session.allergenPreferences = lockedConstraints.allergens;
        ctx.session.lastRecommendations = finalRecommendations;

        if (finalRecommendations.length === 0) {
          const noResultsMsg = buildNoResultsConstraintMessage(lockedConstraints);
          const combinedEmptyMessage = allergenCheck.warningMessage
            ? `${allergenCheck.warningMessage} ${noResultsMsg}`
            : noResultsMsg;

          return {
            toolName,
            detectedIntent: result.parsedIntent.label,
            recommendations: [],
            llmPayload: {
              status: "no_results",
              totalMatches: 0,
              clarifyingQuestion: result.parsedIntent.clarifyingQuestion,
              allergenWarning: allergenCheck.warningMessage,
              enforcedConstraints: {
                city: lockedConstraints.city,
                diet: lockedConstraints.diet,
                allergens: lockedConstraints.allergens,
                maxBudget: lockedConstraints.maxBudget,
                category:
                  lockedConstraints.mealType ??
                  lockedConstraints.cuisines[0] ??
                  null,
              },
              mustNotRelaxConstraints: true,
              instruction:
                "Zero matching dishes exist in the catalogue under the user's hard constraints. Do NOT call recommend_dishes again with relaxed constraints, do NOT substitute an unrelated category, and do NOT invent items or prices. State that no matching dishes are available and ask for explicit approval before changing the budget, diet, or category.",
              noResultsGuidance: {
                message: combinedEmptyMessage,
              },
              recommendations: [],
            },
            actionResult: {
              toolName,
              status: "ok",
              message: combinedEmptyMessage,
            },
            requiresConfirmation: false,
          };
        }

        const baseMessage = `Found ${finalRecommendations.length} matching dishes.`;
        const combinedMessage = allergenCheck.warningMessage
          ? `${allergenCheck.warningMessage} ${baseMessage}`
          : baseMessage;

        return {
          toolName,
          detectedIntent: result.parsedIntent.label,
          recommendations: finalRecommendations,
          llmPayload: {
            status: result.status,
            totalMatches: validatedAll.length,
            clarifyingQuestion: result.parsedIntent.clarifyingQuestion,
            allergenWarning: allergenCheck.warningMessage,
            noResultsGuidance: null,
            recommendations: finalRecommendations.map((item) => ({
              itemIndex: item.rank,
              dishId: item.dish.id,
              dishName: item.dish.name,
              restaurantId: item.restaurant.id,
              restaurantName: item.restaurant.name,
              city: item.restaurant.city,
              cuisine: item.restaurant.cuisine,
              vegType: item.dish.veg_type,
              jainFriendly: item.dish.jain_friendly,
              spiceLevel: item.dish.spice_level,
              allergens: item.dish.allergens,
              price: item.dish.price,
              prepMinutes: item.dish.prep_minutes,
              rating: item.dish.rating,
              reason: item.reason,
            })),
          },
          actionResult: {
            toolName,
            status: "ok",
            message: combinedMessage,
          },
          requiresConfirmation: false,
        };
      }

      case "get_cart": {
        const parsed = GetCartArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            "get_cart does not accept arbitrary parameters."
          );
        }

        const cart = await getCart(ctx.prisma, ctx.session.sessionId);
        return {
          toolName,
          detectedIntent: "view_cart",
          llmPayload: { cart },
          actionResult: {
            toolName,
            status: "ok",
            cart,
          },
          requiresConfirmation: false,
        };
      }

      case "add_to_cart": {
        const parsed = AddToCartArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid add-to-cart arguments."
          );
        }

        const dishId = await resolveDishIdFromContext(
          ctx.prisma,
          ctx.session,
          parsed.data,
          false
        );

        if (ctx.userProfile) {
          const candidateDish = await ctx.prisma.dish.findUnique({
            where: { id: dishId },
            include: {
              restaurant: {
                select: {
                  id: true,
                  name: true,
                  city: true,
                  is_open: true,
                  open_hours: true,
                },
              },
            },
          });
          if (candidateDish) {
            const safety = verifyDishSafety(candidateDish, ctx.userProfile);
            if (!safety.safe) {
              throw new CommerceServiceError(
                409,
                "ALLERGEN_OR_DIET_CONFLICT",
                safety.reasons.join(" ")
              );
            }
          }
        }

        const cart = await addToCart(
          ctx.prisma,
          ctx.session.sessionId,
          {
            dishId,
            quantity: parsed.data.quantity,
          },
          ctx.userId
        );
        ctx.session.pendingOrderConfirmation = false;

        return {
          toolName,
          detectedIntent: "add_to_cart",
          llmPayload: {
            addedDishId: dishId,
            quantityAdded: parsed.data.quantity,
            cart,
          },
          actionResult: {
            toolName,
            status: "ok",
            cart,
            message: `Added ${parsed.data.quantity} item(s) to cart.`,
          },
          requiresConfirmation: false,
        };
      }

      case "update_cart_quantity": {
        const parsed = UpdateCartQuantityArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid cart update arguments."
          );
        }

        const dishId = await resolveDishIdFromContext(
          ctx.prisma,
          ctx.session,
          parsed.data,
          true
        );

        const cart = await updateCartItem(ctx.prisma, ctx.session.sessionId, {
          dishId,
          quantity: parsed.data.quantity,
        });
        ctx.session.pendingOrderConfirmation = false;

        return {
          toolName,
          detectedIntent: "update_cart",
          llmPayload: { updatedDishId: dishId, cart },
          actionResult: {
            toolName,
            status: "ok",
            cart,
            message:
              parsed.data.quantity === 0
                ? "Removed item from cart."
                : `Updated quantity to ${parsed.data.quantity}.`,
          },
          requiresConfirmation: false,
        };
      }

      case "remove_from_cart": {
        const parsed = RemoveFromCartArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid cart removal arguments."
          );
        }

        const dishId = parsed.data.removeAll
          ? undefined
          : await resolveDishIdFromContext(
              ctx.prisma,
              ctx.session,
              parsed.data,
              true
            );

        const cart = await removeCartItem(
          ctx.prisma,
          ctx.session.sessionId,
          dishId
        );
        ctx.session.pendingOrderConfirmation = false;

        return {
          toolName,
          detectedIntent: "remove_from_cart",
          llmPayload: { removedDishId: dishId ?? "ALL", cart },
          actionResult: {
            toolName,
            status: "ok",
            cart,
            message: dishId
              ? "Item removed from cart."
              : "Cleared all items from cart.",
          },
          requiresConfirmation: false,
        };
      }

      case "place_order": {
        const parsed = PlaceOrderArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid place-order arguments."
          );
        }

        const currentCart = await getCart(ctx.prisma, ctx.session.sessionId);
        if (currentCart.items.length === 0) {
          throw new CommerceServiceError(
            400,
            "EMPTY_CART",
            "Your cart is empty. Add at least one dish before placing an order."
          );
        }

        const confirmed = isUserConfirmingOrder(ctx, parsed.data.confirmed);
        if (!confirmed) {
          ctx.session.pendingOrderConfirmation = true;
          const orderPreview = {
            itemCount: currentCart.itemCount,
            subtotal: currentCart.subtotal,
            deliveryFee: currentCart.deliveryFee,
            total: currentCart.total,
            currency: "INR" as const,
            items: currentCart.items.map((item) => ({
              dishId: item.dishId,
              dishName: item.dish.name,
              restaurantName: item.restaurant.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineTotal: item.lineTotal,
            })),
          };

          return {
            toolName,
            detectedIntent: "place_order_confirmation_required",
            llmPayload: {
              confirmationRequired: true,
              orderPreview,
              instruction:
                "Ask the user to explicitly confirm this order summary before placing the order.",
            },
            actionResult: {
              toolName,
              status: "needs_confirmation",
              cart: currentCart,
              orderPreview,
              message: formatOrderConfirmationSummary(orderPreview),
            },
            requiresConfirmation: true,
          };
        }

        const order = await createOrder(
          ctx.prisma,
          ctx.session.sessionId,
          {
            idempotencyKey: parsed.data.idempotencyKey,
            customerName: parsed.data.customerName,
            deliveryAddress: parsed.data.deliveryAddress,
            notes: parsed.data.notes,
          },
          ctx.userId
        );
        ctx.session.pendingOrderConfirmation = false;
        ctx.session.lastOrderId = order.id;

        return {
          toolName,
          detectedIntent: "place_order",
          llmPayload: {
            confirmationRequired: false,
            order,
          },
          actionResult: {
            toolName,
            status: "ok",
            order,
            message: `Order ${order.id} confirmed for ₹${order.total}.`,
          },
          requiresConfirmation: false,
        };
      }

      case "get_order_status": {
        const parsed = GetOrderStatusArgsSchema.safeParse(normalizedArgs);
        if (!parsed.success) {
          throw new CommerceServiceError(
            400,
            "INVALID_TOOL_ARGS",
            parsed.error.issues[0]?.message ?? "Invalid order status arguments."
          );
        }

        const targetOrderId = parsed.data.orderId ?? ctx.session.lastOrderId;
        if (!targetOrderId) {
          throw new CommerceServiceError(
            404,
            "ORDER_NOT_FOUND",
            "No order found in this session yet. Please provide an order ID."
          );
        }

        const order = await getOrderById(ctx.prisma, targetOrderId);
        if (order.sessionId !== ctx.session.sessionId) {
          throw new CommerceServiceError(
            403,
            "UNAUTHORIZED_SESSION_ACCESS",
            "You are not authorized to access orders from another session."
          );
        }

        ctx.session.lastOrderId = order.id;
        return {
          toolName,
          detectedIntent: "check_order_status",
          llmPayload: { order },
          actionResult: {
            toolName,
            status: "ok",
            order,
          },
          requiresConfirmation: false,
        };
      }
    }
  } catch (error) {
    if (error instanceof CommerceServiceError) {
      const friendlyMessage = formatConsistentGuardrailError(
        error.code,
        error.message
      );
      return {
        toolName,
        detectedIntent: "tool_error",
        llmPayload: {
          error: friendlyMessage,
          code: error.code,
        },
        actionResult: {
          toolName,
          status: error.status === 403 ? "rejected" : "error",
          message: friendlyMessage,
        },
        requiresConfirmation: false,
      };
    }
    throw error;
  }
}
