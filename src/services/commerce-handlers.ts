import { NextResponse } from "next/server";
import {
  assertResourceOwnership,
  requireAuthenticatedUser,
  resolveAuthorizedActor,
} from "@/lib/auth/session-guard";
import { getPrismaClient } from "@/lib/prisma";
import type { AuthenticatedUser } from "@/lib/supabase/server";
import {
  AddToCartSchema,
  CreateOrderSchema,
  DeleteCartSchema,
  DishesSearchQuerySchema,
  MenuQuerySchema,
  OrderIdSchema,
  OrdersQuerySchema,
  RestaurantIdSchema,
  RestaurantsQuerySchema,
  UpdateCartSchema,
  UpdateOrderStatusSchema,
} from "@/schemas/commerce";
import {
  addToCart,
  getCart,
  removeCartItem,
  updateCartItem,
  type CartPrismaClient,
} from "@/services/cart-service";
import {
  handleCommerceError,
  parseJsonBody,
  parseOptionalJsonObject,
  validationErrorResponse,
} from "@/services/commerce-helpers";
import {
  createOrder,
  getOrderById,
  listOrdersBySession,
  transitionOrderStatus,
  type OrderPrismaClient,
} from "@/services/order-service";
import {
  getOrCreateUserProfile,
  type UserProfilePrismaClient,
} from "@/services/user-profile-service";

async function ensureAuthUserProfileIfSupported(
  prisma: unknown,
  authUser: AuthenticatedUser | null
) {
  if (
    authUser &&
    prisma &&
    typeof prisma === "object" &&
    "userProfile" in prisma &&
    (prisma as { userProfile?: unknown }).userProfile
  ) {
    await getOrCreateUserProfile(
      prisma as UserProfilePrismaClient,
      authUser
    );
  }
}
import {
  searchDishesPaginated,
  type RecommendationPrismaClient,
} from "@/services/recommendation-engine";
import {
  getRestaurantMenu,
  listRestaurants,
  type RestaurantPrismaClient,
} from "@/services/restaurant-service";

function searchParamsToRecord(url: string): Record<string, string> {
  const { searchParams } = new URL(url);
  const record: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (value !== "") {
      record[key] = value;
    }
  });
  return record;
}

/**
 * Handles GET /api/restaurants.
 */
export async function handleListRestaurants(
  request: Request,
  prismaClient?: RestaurantPrismaClient
): Promise<NextResponse> {
  const rawParams = searchParamsToRecord(request.url);
  if (rawParams.q && !rawParams.search) {
    rawParams.search = rawParams.q;
    delete rawParams.q;
  }

  const parsed = RestaurantsQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return validationErrorResponse(
      "Invalid restaurant query parameters.",
      parsed.error.issues
    );
  }

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as RestaurantPrismaClient);
    const result = await listRestaurants(prisma, parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Restaurants API");
  }
}

/**
 * Handles GET /api/restaurants/[id]/menu.
 */
export async function handleGetRestaurantMenu(
  request: Request,
  rawId: string,
  prismaClient?: RestaurantPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const idParsed = RestaurantIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse(
      "Invalid restaurant ID.",
      idParsed.error.issues
    );
  }

  const rawParams = searchParamsToRecord(request.url);
  if (rawParams.q && !rawParams.search) {
    rawParams.search = rawParams.q;
    delete rawParams.q;
  }

  const queryParsed = MenuQuerySchema.safeParse(rawParams);
  if (!queryParsed.success) {
    return validationErrorResponse(
      "Invalid menu query parameters.",
      queryParsed.error.issues
    );
  }

  try {
    await requireAuthenticatedUser(
      request,
      getUser ? { getUser } : undefined,
      "Please log in to view restaurant menus."
    );
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as RestaurantPrismaClient);
    const result = await getRestaurantMenu(
      prisma,
      idParsed.data,
      queryParsed.data
    );
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Restaurant Menu API");
  }
}

/**
 * Handles GET /api/cart.
 */
export async function handleGetCart(
  request: Request,
  prismaClient?: CartPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const actor = await resolveAuthorizedActor(request, undefined, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await getCart(prisma, actor.sessionId);
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Get Cart API");
  }
}

/**
 * Handles POST /api/cart.
 */
export async function handleAddToCart(
  request: Request,
  prismaClient?: CartPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const parsed = AddToCartSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid add-to-cart request.",
        parsed.error.issues
      );
    }

    const actor = await resolveAuthorizedActor(request, parsed.data.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    await ensureAuthUserProfileIfSupported(prisma, actor.authUser);
    const cart = await addToCart(
      prisma,
      actor.sessionId,
      {
        dishId: parsed.data.dishId,
        quantity: parsed.data.quantity,
        replaceCart: parsed.data.replaceCart,
      },
      actor.userId
    );
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Add to Cart API");
  }
}

/**
 * Handles PATCH /api/cart.
 */
export async function handleUpdateCart(
  request: Request,
  prismaClient?: CartPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const parsed = UpdateCartSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid cart update request.",
        parsed.error.issues
      );
    }

    const actor = await resolveAuthorizedActor(request, parsed.data.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await updateCartItem(prisma, actor.sessionId, {
      dishId: parsed.data.dishId,
      quantity: parsed.data.quantity,
    });
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Update Cart API");
  }
}

/**
 * Handles DELETE /api/cart (removes a dish when dishId is specified, or clears cart).
 */
export async function handleDeleteCart(
  request: Request,
  prismaClient?: CartPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const bodyObj = await parseOptionalJsonObject(request);
    const { searchParams } = new URL(request.url);
    const merged = {
      dishId:
        typeof bodyObj.dishId === "string"
          ? bodyObj.dishId
          : (searchParams.get("dishId") ?? undefined),
      sessionId:
        typeof bodyObj.sessionId === "string"
          ? bodyObj.sessionId
          : undefined,
    };

    const parsed = DeleteCartSchema.safeParse(merged);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid delete cart request.",
        parsed.error.issues
      );
    }

    const actor = await resolveAuthorizedActor(request, parsed.data.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await removeCartItem(
      prisma,
      actor.sessionId,
      parsed.data.dishId
    );
    return NextResponse.json({ cart }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Delete Cart API");
  }
}

/**
 * Handles POST /api/orders.
 */
export async function handleCreateOrder(
  request: Request,
  prismaClient?: OrderPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const bodyObj = await parseOptionalJsonObject(request);
    const headerKey = request.headers.get("idempotency-key")?.trim();
    const candidate = {
      ...bodyObj,
      idempotencyKey:
        bodyObj.idempotencyKey ?? (headerKey && headerKey.length > 0 ? headerKey : undefined),
    };

    const parsed = CreateOrderSchema.safeParse(candidate);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid order request.",
        parsed.error.issues
      );
    }

    const actor = await resolveAuthorizedActor(request, parsed.data.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    await ensureAuthUserProfileIfSupported(prisma, actor.authUser);
    const order = await createOrder(
      prisma,
      actor.sessionId,
      parsed.data,
      actor.userId
    );
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleCommerceError(error, "Create Order API");
  }
}

/**
 * Handles GET /api/orders/[id].
 */
export async function handleGetOrder(
  request: Request,
  rawId: string,
  prismaClient?: OrderPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const idParsed = OrderIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse("Invalid order ID.", idParsed.error.issues);
  }

  try {
    const authUser = await requireAuthenticatedUser(
      request,
      getUser ? { getUser } : undefined,
      "Please log in to view your orders."
    );
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    const order = await getOrderById(prisma, idParsed.data);
    await assertResourceOwnership(
      request,
      { userId: order.userId, sessionId: order.sessionId },
      { getUser: async () => authUser }
    );
    return NextResponse.json({ order }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Get Order API");
  }
}

/**
 * Handles GET /api/orders?sessionId=... (paginated order history).
 */
export async function handleListOrders(
  request: Request,
  prismaClient?: OrderPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const rawParams = searchParamsToRecord(request.url);

  try {
    const actor = await resolveAuthorizedActor(request, rawParams.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    rawParams.sessionId = actor.sessionId;

    const parsed = OrdersQuerySchema.safeParse(rawParams);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid orders query parameters.",
        parsed.error.issues
      );
    }

    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    const result = await listOrdersBySession(prisma, parsed.data.sessionId, {
      status: parsed.data.status,
      page: parsed.data.page,
      limit: parsed.data.limit,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "List Orders API");
  }
}

/**
 * Handles PATCH /api/orders/[id] for valid state transitions & cancellations.
 */
export async function handleTransitionOrderStatus(
  request: Request,
  rawId: string,
  prismaClient?: OrderPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const idParsed = OrderIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse("Invalid order ID.", idParsed.error.issues);
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = UpdateOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid order status transition request.",
        parsed.error.issues
      );
    }

    const actor = await resolveAuthorizedActor(request, parsed.data.sessionId, {
      ...(getUser ? { getUser } : {}),
      requireAuth: true,
    });
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    const order = await transitionOrderStatus(
      prisma,
      idParsed.data,
      actor.sessionId,
      parsed.data.status,
      parsed.data.note
    );
    return NextResponse.json({ order }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Transition Order Status API");
  }
}

/**
 * Handles GET /api/dishes for combined advanced dish search.
 */
export async function handleSearchDishes(
  request: Request,
  prismaClient?: RecommendationPrismaClient
): Promise<NextResponse> {
  const rawParams = searchParamsToRecord(request.url);
  if (rawParams.q && !rawParams.query) {
    rawParams.query = rawParams.q;
    delete rawParams.q;
  }

  const parsed = DishesSearchQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return validationErrorResponse(
      "Invalid dish search query parameters.",
      parsed.error.issues
    );
  }

  try {
    const excludeAllergens = parsed.data.excludeAllergens
      ? parsed.data.excludeAllergens
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean)
      : undefined;

    const prisma =
      prismaClient ??
      (getPrismaClient() as unknown as RecommendationPrismaClient);
    const result = await searchDishesPaginated(prisma, {
      query: parsed.data.query,
      city: parsed.data.city,
      cuisine: parsed.data.cuisine,
      vegType: parsed.data.vegType,
      jainFriendly:
        parsed.data.jainFriendly === undefined
          ? undefined
          : parsed.data.jainFriendly === "true",
      maxPrice: parsed.data.maxBudget,
      minRating: parsed.data.minRating,
      excludeAllergens,
      isOpenOnly: parsed.data.isOpenOnly === "true",
      category: parsed.data.category,
      sortBy: parsed.data.sortBy,
      page: parsed.data.page,
      limit: parsed.data.limit,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Dishes Search API");
  }
}
