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

export const ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  confirmed: ["preparing", "cancelled"],
  preparing: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function isValidOrderTransition(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export interface OrderStatusHistoryRow {
  id: string;
  order_id: string;
  status: OrderStatus;
  note: string | null;
  changed_at: Date;
}

export interface OrderRecord {
  id: string;
  session_id: string;
  user_id?: string | null;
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
  status_history?: OrderStatusHistoryRow[];
}

export interface OrderTransactionClient {
  order: {
    findUnique: (args: {
      where: { id?: string; idempotency_key?: string };
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
    }) => Promise<OrderRecord | null>;
    create: (args: {
      data: {
        id: string;
        session_id: string;
        user_id?: string | null;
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
        status_history?: {
          create: Array<{
            status: OrderStatus;
            note: string | null;
          }>;
        };
      };
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
    }) => Promise<OrderRecord>;
    update?: (args: {
      where: { id: string };
      data: {
        status: OrderStatus;
        status_history?: {
          create: Array<{
            status: OrderStatus;
            note: string | null;
          }>;
        };
      };
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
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
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
    }) => Promise<OrderRecord | null>;
    findMany?: (args: {
      where?: { session_id?: string; status?: OrderStatus };
      skip?: number;
      take?: number;
      orderBy?: Array<{ created_at: "desc" | "asc" }>;
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
    }) => Promise<OrderRecord[]>;
    count?: (args: {
      where?: { session_id?: string; status?: OrderStatus };
    }) => Promise<number>;
    update?: (args: {
      where: { id: string };
      data: {
        status: OrderStatus;
        status_history?: {
          create: Array<{
            status: OrderStatus;
            note: string | null;
          }>;
        };
      };
      include: {
        items: true;
        status_history?: { orderBy: { changed_at: "asc" } };
      };
    }) => Promise<OrderRecord>;
  };
  $transaction: <T>(
    fn: (tx: OrderTransactionClient) => Promise<T>,
    options?: { maxWait?: number; timeout?: number }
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
  const statusHistory =
    record.status_history && record.status_history.length > 0
      ? record.status_history.map((entry) => ({
          id: entry.id,
          status: entry.status,
          note: entry.note,
          changedAt: entry.changed_at.toISOString(),
        }))
      : [
          {
            id: `${record.id}_init`,
            status: record.status,
            note: "Order recorded by backend service.",
            changedAt: record.created_at.toISOString(),
          },
        ];

  return {
    id: record.id,
    sessionId: record.session_id,
    ...(record.user_id !== undefined ? { userId: record.user_id } : {}),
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
    statusHistory,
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
  input: Omit<CreateOrderInput, "sessionId">,
  userId?: string | null
): Promise<OrderView> {
  const idempotencyKey = input.idempotencyKey ?? null;

  try {
    const created = await prisma.$transaction(
      async (tx) => {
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
          ...(userId ? { user_id: userId } : {}),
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
          status_history: {
            create: [
              {
                status: "confirmed",
                note: "Order confirmed and locked to verified catalog prices.",
              },
            ],
          },
        },
        include: {
          items: true,
          status_history: { orderBy: { changed_at: "asc" } },
        },
      });
      },
      { maxWait: 10000, timeout: 15000 }
    );

    return formatOrder(created);
  } catch (error) {
    if (error instanceof CommerceServiceError) {
      throw error;
    }

    if (idempotencyKey && isUniqueConstraintError(error)) {
      const existing = await prisma.order.findUnique({
        where: { idempotency_key: idempotencyKey },
        include: {
          items: true,
          status_history: { orderBy: { changed_at: "asc" } },
        },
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
 * Retrieves an order by its unique ID along with its line items and status history.
 */
export async function getOrderById(
  prisma: OrderPrismaClient,
  orderId: string
): Promise<OrderView> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      status_history: { orderBy: { changed_at: "asc" } },
    },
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

/**
 * Lists orders for a session ordered newest-first with optional status filter.
 */
export async function listOrdersBySession(
  prisma: OrderPrismaClient,
  sessionId: string,
  options?: { status?: OrderStatus; page?: number; limit?: number }
) {
  if (!prisma.order.findMany || !prisma.order.count) {
    throw new CommerceServiceError(
      501,
      "ORDER_HISTORY_UNSUPPORTED",
      "Order history listing is not available on this database client."
    );
  }

  const page = options?.page ?? 1;
  const limit = options?.limit ?? 20;
  const where = {
    session_id: sessionId,
    ...(options?.status ? { status: options.status } : {}),
  };

  const [records, total] = await Promise.all([
    prisma.order.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ created_at: "desc" }],
      include: {
        items: true,
        status_history: { orderBy: { changed_at: "asc" } },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    orders: records.map(formatOrder),
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Validates and applies an order state transition (including cancellation)
 * scoped to the owning session and appends an audit entry to status_history.
 */
export async function transitionOrderStatus(
  prisma: OrderPrismaClient,
  orderId: string,
  sessionId: string,
  nextStatus: OrderStatus,
  note?: string
): Promise<OrderView> {
  if (!prisma.order.update) {
    throw new CommerceServiceError(
      501,
      "ORDER_UPDATE_UNSUPPORTED",
      "Order status updates are not available on this database client."
    );
  }

  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      status_history: { orderBy: { changed_at: "asc" } },
    },
  });

  if (!existing) {
    throw new CommerceServiceError(
      404,
      "ORDER_NOT_FOUND",
      `Order "${orderId}" was not found.`
    );
  }

  if (existing.session_id !== sessionId) {
    throw new CommerceServiceError(
      403,
      "UNAUTHORIZED_SESSION_ACCESS",
      "You are not authorized to update orders belonging to another session."
    );
  }

  if (existing.status === nextStatus) {
    return formatOrder(existing);
  }

  if (!isValidOrderTransition(existing.status, nextStatus)) {
    throw new CommerceServiceError(
      409,
      "INVALID_ORDER_TRANSITION",
      `Cannot transition order "${orderId}" from "${existing.status}" to "${nextStatus}".`
    );
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: {
      status: nextStatus,
      status_history: {
        create: [
          {
            status: nextStatus,
            note:
              note ??
              `Status updated from ${existing.status} to ${nextStatus}.`,
          },
        ],
      },
    },
    include: {
      items: true,
      status_history: { orderBy: { changed_at: "asc" } },
    },
  });

  return formatOrder(updated);
}
