import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AnySchema } from "@modelcontextprotocol/sdk/server/zod-compat.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { redactSensitiveOutput, sanitizeUntrustedText } from "@/agents/system-prompt";
import {
  DISCOVERY_MCP_TOOL_NAMES,
  GetMenuInputSchema,
  GetRestaurantDetailsInputSchema,
  RecommendRestaurantsInputSchema,
  SearchDishesInputSchema,
  SearchRestaurantsInputSchema,
  type DiscoveryMcpToolName,
} from "@/mcp/schemas/discovery";
import type {
  GetMenuMcpResult,
  GetRestaurantDetailsMcpResult,
  McpSanitizedRestaurant,
  RecommendedRestaurantEntry,
  RecommendRestaurantsMcpResult,
  SearchDishesMcpResult,
  SearchRestaurantsMcpResult,
} from "@/mcp/types/discovery";
import { CommerceServiceError } from "@/services/commerce-helpers";
import {
  recommendFood,
  searchCatalogDishes,
  type RecommendationPrismaClient,
} from "@/services/recommendation-engine";
import {
  getRestaurantMenu,
  listRestaurants,
  type RestaurantPrismaClient,
} from "@/services/restaurant-service";
import type { RestaurantRecord } from "@/types/commerce";

export type DiscoveryPrismaClient = RestaurantPrismaClient &
  RecommendationPrismaClient;

interface DiscoveryToolSpec {
  name: DiscoveryMcpToolName;
  title: string;
  description: string;
  inputSchema: AnySchema;
}

export const DISCOVERY_MCP_TOOL_SPECS: readonly DiscoveryToolSpec[] = [
  {
    name: "search_restaurants",
    title: "Search Restaurants",
    description:
      "Search restaurants by city, cuisine, location, budget/price band, minimum rating, open status, and keyword.",
    inputSchema: SearchRestaurantsInputSchema,
  },
  {
    name: "get_restaurant_details",
    title: "Get Restaurant Details",
    description:
      "Retrieve detailed profile information for a restaurant by ID along with its available menu.",
    inputSchema: GetRestaurantDetailsInputSchema,
  },
  {
    name: "search_dishes",
    title: "Search Dishes",
    description:
      "Search dishes by name, cuisine, meal category, veg/nonveg/Jain diet, max price, and allergen exclusions.",
    inputSchema: SearchDishesInputSchema,
  },
  {
    name: "recommend_restaurants",
    title: "Recommend Restaurants",
    description:
      "Generate ranked restaurant recommendations based on craving query, cuisine, location, budget, diet, and rating.",
    inputSchema: RecommendRestaurantsInputSchema,
  },
  {
    name: "get_menu",
    title: "Get Restaurant Menu",
    description:
      "Retrieve the menu of a selected restaurant with optional dietary, price, allergen, and search filters.",
    inputSchema: GetMenuInputSchema,
  },
] as const;

function sanitizeRestaurant(
  r: RestaurantRecord & { dishCount?: number }
): McpSanitizedRestaurant {
  return {
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: sanitizeUntrustedText(r.description, 200),
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    open_hours: r.open_hours,
    is_open: r.is_open,
    price_band: r.price_band,
    ...(r.dishCount !== undefined ? { dishCount: r.dishCount } : {}),
  };
}

function budgetToMaxPriceBand(maxBudget: number): number {
  if (maxBudget <= 180) return 1;
  if (maxBudget <= 320) return 2;
  if (maxBudget <= 550) return 3;
  return 4;
}

function formatToolSuccess(payload: unknown): CallToolResult {
  return {
    isError: false,
    content: [
      {
        type: "text",
        text: JSON.stringify(payload),
      },
    ],
  };
}

function formatToolError(code: string, message: string): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify({
          error: {
            code,
            message,
          },
        }),
      },
    ],
  };
}

/**
 * Validates and executes a Phase 10 MCP discovery/recommendation tool using
 * existing Prisma services without duplicating query or business logic.
 */
export async function executeDiscoveryMcpTool(
  toolName: string,
  rawArgs: unknown,
  prisma: DiscoveryPrismaClient
): Promise<CallToolResult> {
  if (!(DISCOVERY_MCP_TOOL_NAMES as readonly string[]).includes(toolName)) {
    return formatToolError(
      "UNKNOWN_TOOL",
      `Tool "${toolName}" is not supported by Twiggy Genie MCP.`
    );
  }

  const argsObj =
    rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
      ? rawArgs
      : {};

  try {
    switch (toolName as DiscoveryMcpToolName) {
      case "search_restaurants": {
        const parsed = SearchRestaurantsInputSchema.safeParse(argsObj);
        if (!parsed.success) {
          return formatToolError(
            "INVALID_INPUT",
            parsed.error.issues[0]?.message ??
              "Invalid search_restaurants parameters."
          );
        }

        const maxPriceBand =
          parsed.data.maxBudget !== undefined
            ? budgetToMaxPriceBand(parsed.data.maxBudget)
            : undefined;

        const res = await listRestaurants(prisma, {
          city: parsed.data.city,
          cuisine: parsed.data.cuisine,
          location: parsed.data.location,
          search: parsed.data.search,
          isOpen:
            parsed.data.isOpen === undefined
              ? undefined
              : parsed.data.isOpen
                ? "true"
                : "false",
          priceBand: parsed.data.priceBand,
          maxPriceBand,
          minRating: parsed.data.minRating,
          page: 1,
          limit: parsed.data.limit,
        });

        const payload: SearchRestaurantsMcpResult = {
          restaurants: res.restaurants.map(sanitizeRestaurant),
          total: res.pagination.total,
        };
        return formatToolSuccess(payload);
      }

      case "get_restaurant_details": {
        const parsed = GetRestaurantDetailsInputSchema.safeParse(argsObj);
        if (!parsed.success) {
          return formatToolError(
            "INVALID_INPUT",
            parsed.error.issues[0]?.message ??
              "Invalid get_restaurant_details parameters."
          );
        }

        const menuResult = await getRestaurantMenu(
          prisma,
          parsed.data.restaurantId,
          {}
        );

        const payload: GetRestaurantDetailsMcpResult = {
          restaurant: sanitizeRestaurant(menuResult.restaurant),
          ...(parsed.data.includeMenu ? { menu: menuResult.dishes } : {}),
          totalDishes: menuResult.totalDishes,
        };
        return formatToolSuccess(payload);
      }

      case "search_dishes": {
        const parsed = SearchDishesInputSchema.safeParse(argsObj);
        if (!parsed.success) {
          return formatToolError(
            "INVALID_INPUT",
            parsed.error.issues[0]?.message ?? "Invalid search_dishes parameters."
          );
        }

        const searchTerm = parsed.data.query ?? parsed.data.name;
        const dishes = await searchCatalogDishes(prisma, {
          query: searchTerm,
          cuisine: parsed.data.cuisine,
          category: parsed.data.category,
          vegType: parsed.data.vegType,
          jainFriendly: parsed.data.jainFriendly,
          maxPrice: parsed.data.maxPrice,
          minRating: parsed.data.minRating,
          excludeAllergens: parsed.data.excludeAllergens,
          city: parsed.data.city,
          isOpenOnly: parsed.data.isOpenOnly,
          sortBy: parsed.data.sortBy,
          limit: parsed.data.limit,
        });

        const payload: SearchDishesMcpResult = {
          dishes: dishes.map((dish) => ({
            id: dish.id,
            name: dish.name,
            veg_type: dish.veg_type,
            jain_friendly: dish.jain_friendly,
            spice_level: dish.spice_level,
            allergens: dish.allergens,
            price: dish.price,
            prep_minutes: dish.prep_minutes,
            rating: dish.rating,
            restaurant: dish.restaurant,
          })),
          total: dishes.length,
        };
        return formatToolSuccess(payload);
      }

      case "recommend_restaurants": {
        const parsed = RecommendRestaurantsInputSchema.safeParse(argsObj);
        if (!parsed.success) {
          return formatToolError(
            "INVALID_INPUT",
            parsed.error.issues[0]?.message ??
              "Invalid recommend_restaurants parameters."
          );
        }

        const targetCity = parsed.data.city ?? parsed.data.location;
        const queryParts = [
          parsed.data.query,
          parsed.data.cuisine ? `${parsed.data.cuisine} food` : undefined,
          targetCity ? `in ${targetCity}` : undefined,
          parsed.data.maxBudget ? `under ₹${parsed.data.maxBudget}` : undefined,
        ].filter(Boolean);

        const synthesizedQuery =
          queryParts.length > 0 ? queryParts.join(" ") : "top rated food";

        const diet = parsed.data.jainFriendly
          ? "jain"
          : parsed.data.vegType;

        const recRes = await recommendFood(prisma, {
          query: synthesizedQuery,
          page: 1,
          limit: 20,
          profile: {
            ...(diet ? { diet } : {}),
            ...(targetCity ? { city: targetCity } : {}),
            ...(parsed.data.maxBudget
              ? { maxBudget: parsed.data.maxBudget }
              : {}),
            ...(parsed.data.excludedAllergens
              ? { allergens: parsed.data.excludedAllergens }
              : {}),
          },
        });

        const grouped = new Map<string, RecommendedRestaurantEntry>();
        for (const item of recRes.recommendations) {
          if (
            parsed.data.minRating !== undefined &&
            item.restaurant.rating < parsed.data.minRating
          ) {
            continue;
          }

          let entry = grouped.get(item.restaurant.id);
          if (!entry) {
            entry = {
              rank: grouped.size + 1,
              matchScore: item.matchScore,
              reason: item.reason,
              restaurant: item.restaurant,
              topDishes: [],
            };
            grouped.set(item.restaurant.id, entry);
          }

          if (entry.topDishes.length < 3) {
            entry.topDishes.push({
              ...item.dish,
              matchScore: item.matchScore,
              reason: item.reason,
            });
          }
        }

        const recommendations = Array.from(grouped.values()).slice(
          0,
          parsed.data.limit
        );

        const payload: RecommendRestaurantsMcpResult = {
          recommendations,
          total: recommendations.length,
          query: synthesizedQuery,
        };
        return formatToolSuccess(payload);
      }

      case "get_menu": {
        const parsed = GetMenuInputSchema.safeParse(argsObj);
        if (!parsed.success) {
          return formatToolError(
            "INVALID_INPUT",
            parsed.error.issues[0]?.message ?? "Invalid get_menu parameters."
          );
        }

        const menuResult = await getRestaurantMenu(
          prisma,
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

        const payload: GetMenuMcpResult = {
          restaurant: sanitizeRestaurant(menuResult.restaurant),
          dishes: menuResult.dishes,
          totalDishes: menuResult.totalDishes,
        };
        return formatToolSuccess(payload);
      }
    }
  } catch (error) {
    if (error instanceof CommerceServiceError) {
      return formatToolError(error.code, error.message);
    }

    const safeMessage =
      error instanceof Error
        ? redactSensitiveOutput(
            error.message.replace(/:\/\/[^@]+@/g, "://***@")
          )
        : "Unknown error";
    console.error(`Discovery MCP tool "${toolName}" error:`, safeMessage);
    return formatToolError(
      "INTERNAL_ERROR",
      "Service temporarily unavailable. Please try again shortly."
    );
  }
}

/**
 * Registers the 5 Phase 10 public discovery and recommendation MCP tools
 * on an McpServer instance.
 */
export function registerDiscoveryMcpTools(
  server: McpServer,
  prisma: DiscoveryPrismaClient
): void {
  for (const spec of DISCOVERY_MCP_TOOL_SPECS) {
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
      },
      async (args: unknown) => executeDiscoveryMcpTool(spec.name, args, prisma)
    );
  }
}
