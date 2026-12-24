import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import {
  AddToCartSchema,
  CreateOrderSchema,
  DeleteCartSchema,
  MenuQuerySchema,
  OrderIdSchema,
  RestaurantIdSchema,
  RestaurantsQuerySchema,
  UpdateCartSchema,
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
  resolveSessionId,
  validationErrorResponse,
} from "@/services/commerce-helpers";
import {
  createOrder,
  getOrderById,
  type OrderPrismaClient,
} from "@/services/order-service";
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
  prismaClient?: RestaurantPrismaClient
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
  prismaClient?: CartPrismaClient
): Promise<NextResponse> {
  try {
    const sessionId = resolveSessionId(request);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await getCart(prisma, sessionId);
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
  prismaClient?: CartPrismaClient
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

    const sessionId = resolveSessionId(request, parsed.data.sessionId);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await addToCart(prisma, sessionId, {
      dishId: parsed.data.dishId,
      quantity: parsed.data.quantity,
    });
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
  prismaClient?: CartPrismaClient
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

    const sessionId = resolveSessionId(request, parsed.data.sessionId);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await updateCartItem(prisma, sessionId, {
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
  prismaClient?: CartPrismaClient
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

    const sessionId = resolveSessionId(request, parsed.data.sessionId);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as CartPrismaClient);
    const cart = await removeCartItem(prisma, sessionId, parsed.data.dishId);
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
  prismaClient?: OrderPrismaClient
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

    const sessionId = resolveSessionId(request, parsed.data.sessionId);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    const order = await createOrder(prisma, sessionId, parsed.data);
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleCommerceError(error, "Create Order API");
  }
}

/**
 * Handles GET /api/orders/[id].
 */
export async function handleGetOrder(
  _request: Request,
  rawId: string,
  prismaClient?: OrderPrismaClient
): Promise<NextResponse> {
  const idParsed = OrderIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse("Invalid order ID.", idParsed.error.issues);
  }

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as OrderPrismaClient);
    const order = await getOrderById(prisma, idParsed.data);
    return NextResponse.json({ order }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Get Order API");
  }
}
