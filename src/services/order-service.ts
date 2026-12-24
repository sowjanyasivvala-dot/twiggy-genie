import crypto from "node:crypto";
import type { CreateOrderInput } from "@/schemas/commerce";
import { CommerceServiceError } from "@/services/commerce-helpers";
import type { OrderStatus, OrderView } from "@/types/commerce";

export interface OrderCartItemRecord {
  id: string;
  dish_id: string;
  quantity: number;
  dish: {
    id: string;
    name: string;
    price: number;
    prep_minutes: number;
    restaurant: {
      id: string;
      name: string;
      lat: number;
      lng: number;
      is_open: boolean;
    };
  };
}

export interface OrderRecord {
  id: string;
  session_id: string;
  idempotency_key: string | null;
  status: OrderStatus;
  customer_name: string | null;
  delivery_address: string | null;
  notes: string | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  estimated_eta_minutes: number;
  created_at: Date;
  updated_at: Date;
  items: Array<{
    id: string;
    dish_id: string;
    restaurant_id: string;
    dish_name: string;
    restaurant_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
    prep_minutes: number;
  }>;
}

export interface OrderTransactionClient {
  order: {
    findUnique: (args: {
      where: { id?: string; idempotency_key?: string };
      include: { items: true };
    }) => Promise<OrderRecord | null>;
    create: (args: {
      data: {
        id: string;
        session_id: string;
        idempotency_key: string | null;
        status: OrderStatus;
        customer_name: string | null;
        delivery_address: string | null;
        delivery_lat: number | null;
        delivery_lng: number | null;
        notes: string | null;
        subtotal: number;
        delivery_fee: number;
        total: number;
        estimated_eta_minutes: number;
        items: {
          create: Array<{
            dish_id: string;
            restaurant_id: string;
            dish_name: string;
            restaurant_name: string;
            unit_price: number;
            quantity: number;
            line_total: number;
            prep_minutes: number;
          }>;
        };
      };
      include: { items: true };
    }) => Promise<OrderRecord>;
  };
  cart: {
    findUnique: (args: {
      where: { session_id: string };
      include: {
        items: {
          orderBy: { created_at: "asc" };
          include: {
            dish: {
              include: {
                restaurant: {
                  select: {
                    id: true;
                    name: true;
                    lat: true;
                    lng: true;
                    is_open: true;
                  };
                };
              };
            };
          };
        };
      };
    }) => Promise<{ id: string; session_id: string; items: OrderCartItemRecord[] } | null>;
  };
  cartItem: {
    deleteMany: (args: {
      where: { cart_id: string };
    }) => Promise<{ count: number }>;
  };
}

export interface OrderPrismaClient {
  order: {
    findUnique: (args: {
      where: { id?: string; idempotency_key?: string };
      include: { items: true };
    }) => Promise<OrderRecord | null>;
  };
  $transaction: <T>(
    fn: (tx: OrderTransactionClient) => Promise<T>
  ) => Promise<T>;
}

/**
 * Generates a unique, human-readable order identifier.
 */
export function generateOrderId(now = new Date()): string {
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/**
 * Estimates delivery ETA from max dish prep time plus travel time.
 */
export function calculateEstimatedEtaMinutes(
  items: OrderCartItemRecord[],
  deliveryLat?: number,
  deliveryLng?: number
): number {
  const maxPrepMinutes = items.reduce(
    (max, item) => Math.max(max, item.dish.prep_minutes),
    10
  );

  let travelMinutes = 15;
  const primaryRestaurant = items[0]?.dish.restaurant;
  if (
    primaryRestaurant &&
    deliveryLat !== undefined &&
    deliveryLng !== undefined
  ) {
    const distanceKm = calculateDistanceKm(
      primaryRestaurant.lat,
      primaryRestaurant.lng,
      deliveryLat,
      deliveryLng
    );
    travelMinutes = Math.max(10, Math.min(60, Math.round(distanceKm * 3) + 8));
  }

  return maxPrepMinutes + travelMinutes;
}

export function formatOrder(record: OrderRecord): OrderView {
  return {
    id: record.id,
    sessionId: record.session_id,
    idempotencyKey: record.idempotency_key,
    status: record.status,
    customerName: record.customer_name,
    deliveryAddress: record.delivery_address,
    notes: record.notes,
    subtotal: record.subtotal,
    deliveryFee: record.delivery_fee,
    total: record.total,
    currency: "INR",
    estimatedEtaMinutes: record.estimated_eta_minutes,
    createdAt: record.created_at.toISOString(),
    updatedAt: record.updated_at.toISOString(),
    items: record.items.map((item) => ({
      id: item.id,
      dishId: item.dish_id,
      restaurantId: item.restaurant_id,
      dishName: item.dish_name,
      restaurantName: item.restaurant_name,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      lineTotal: item.line_total,
      prepMinutes: item.prep_minutes,
    })),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Atomically converts a validated cart into an order, locking item prices from
 * PostgreSQL and clearing cart items inside a single transaction.
 */
export async function createOrder(
  prisma: OrderPrismaClient,
  sessionId: string,
  input: Omit<CreateOrderInput, "sessionId">
): Promise<OrderView> {
  const idempotencyKey = input.idempotencyKey ?? null;

  try {
    const created = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.order.findUnique({
          where: { idempotency_key: idempotencyKey },
          include: { items: true },
        });
        if (existing) {
          throw new CommerceServiceError(
            409,
            "DUPLICATE_ORDER",
            "An order with this idempotency key has already been submitted.",
            { order: formatOrder(existing) }
          );
        }
      }

      const cart = await tx.cart.findUnique({
        where: { session_id: sessionId },
        include: {
          items: {
            orderBy: { created_at: "asc" },
            include: {
              dish: {
                include: {
                  restaurant: {
                    select: {
                      id: true,
                      name: true,
                      lat: true,
                      lng: true,
                      is_open: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!cart || cart.items.length === 0) {
        throw new CommerceServiceError(
          400,
          "EMPTY_CART",
          "Cannot place an order with an empty cart."
        );
      }

      const closedItem = cart.items.find(
        (item) => !item.dish.restaurant.is_open
      );
      if (closedItem) {
        throw new CommerceServiceError(
          409,
          "RESTAURANT_CLOSED",
          `Cannot place order because ${closedItem.dish.restaurant.name} is currently closed.`
        );
      }

      const orderItemsData = cart.items.map((item) => {
        const unitPrice = item.dish.price;
        return {
          dish_id: item.dish.id,
          restaurant_id: item.dish.restaurant.id,
          dish_name: item.dish.name,
          restaurant_name: item.dish.restaurant.name,
          unit_price: unitPrice,
          quantity: item.quantity,
          line_total: unitPrice * item.quantity,
          prep_minutes: item.dish.prep_minutes,
        };
      });

      const subtotal = orderItemsData.reduce(
        (sum, item) => sum + item.line_total,
        0
      );
      const deliveryFee = 0;
      const total = subtotal + deliveryFee;
      const estimatedEtaMinutes = calculateEstimatedEtaMinutes(
        cart.items,
        input.deliveryLat,
        input.deliveryLng
      );

      // Consume cart items first so concurrent checkouts cannot double-order the same cart.
      const consumed = await tx.cartItem.deleteMany({
        where: { cart_id: cart.id },
      });

      if (consumed.count === 0) {
        throw new CommerceServiceError(
          409,
          "DUPLICATE_ORDER",
          "This cart has already been checked out."
        );
      }

      return tx.order.create({
        data: {
          id: generateOrderId(),
          session_id: sessionId,
          idempotency_key: idempotencyKey,
          status: "confirmed",
          customer_name: input.customerName ?? null,
          delivery_address: input.deliveryAddress ?? null,
          delivery_lat: input.deliveryLat ?? null,
          delivery_lng: input.deliveryLng ?? null,
          notes: input.notes ?? null,
          subtotal,
          delivery_fee: deliveryFee,
          total,
          estimated_eta_minutes: estimatedEtaMinutes,
          items: {
            create: orderItemsData,
          },
        },
        include: { items: true },
      });
    });

    return formatOrder(created);
  } catch (error) {
    if (error instanceof CommerceServiceError) {
      throw error;
    }

    if (idempotencyKey && isUniqueConstraintError(error)) {
      const existing = await prisma.order.findUnique({
        where: { idempotency_key: idempotencyKey },
        include: { items: true },
      });
      if (existing) {
        throw new CommerceServiceError(
          409,
          "DUPLICATE_ORDER",
          "An order with this idempotency key has already been submitted.",
          { order: formatOrder(existing) }
        );
      }
    }

    throw error;
  }
}

/**
 * Retrieves an order by its unique ID along with its line items.
 */
export async function getOrderById(
  prisma: OrderPrismaClient,
  orderId: string
): Promise<OrderView> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order) {
    throw new CommerceServiceError(
      404,
      "ORDER_NOT_FOUND",
      `Order "${orderId}" was not found.`
    );
  }

  return formatOrder(order);
}
