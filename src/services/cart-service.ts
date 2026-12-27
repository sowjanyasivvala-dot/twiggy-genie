import {
  MAX_ITEM_QUANTITY,
  type AddToCartInput,
  type UpdateCartInput,
} from "@/schemas/commerce";
import { CommerceServiceError } from "@/services/commerce-helpers";
import type { CartItemView, CartSummary, MenuDish } from "@/types/commerce";

export interface CartDishRecord extends MenuDish {
  restaurant: {
    id: string;
    name: string;
    city: string;
    is_open: boolean;
    open_hours: string;
  };
}

export interface CartItemRecord {
  id: string;
  cart_id: string;
  dish_id: string;
  quantity: number;
  dish: CartDishRecord;
}

export interface CartRecord {
  id: string;
  session_id: string;
  user_id?: string | null;
  items: CartItemRecord[];
}

export interface CartPrismaClient {
  dish: {
    findUnique: (args: {
      where: { id: string };
      include: {
        restaurant: {
          select: {
            id: true;
            name: true;
            city: true;
            is_open: true;
            open_hours: true;
          };
        };
      };
    }) => Promise<CartDishRecord | null>;
  };
  cart: {
    findUnique: (args: {
      where: { session_id: string };
      include?: {
        items: {
          orderBy: { created_at: "asc" };
          include: {
            dish: {
              include: {
                restaurant: {
                  select: {
                    id: true;
                    name: true;
                    city: true;
                    is_open: true;
                    open_hours: true;
                  };
                };
              };
            };
          };
        };
      };
    }) => Promise<CartRecord | null>;
    upsert: (args: {
      where: { session_id: string };
      create: { session_id: string; user_id?: string | null };
      update: { user_id?: string | null };
    }) => Promise<{ id: string; session_id: string }>;
  };
  cartItem: {
    findUnique: (args: {
      where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
      include?: {
        dish: {
          include: {
            restaurant: {
              select: {
                id: true;
                name: true;
                city: true;
                is_open: true;
                open_hours: true;
              };
            };
          };
        };
      };
    }) => Promise<CartItemRecord | null>;
    upsert: (args: {
      where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
      create: { cart_id: string; dish_id: string; quantity: number };
      update: { quantity: number };
    }) => Promise<unknown>;
    update: (args: {
      where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
      data: { quantity: number };
    }) => Promise<unknown>;
    deleteMany: (args: {
      where: { cart_id: string; dish_id?: string };
    }) => Promise<{ count: number }>;
  };
}

const CART_INCLUDE = {
  items: {
    orderBy: { created_at: "asc" as const },
    include: {
      dish: {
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
      },
    },
  },
} as const;

/**
 * Computes cart totals exclusively from database dish prices.
 */
export function buildCartSummary(
  sessionId: string,
  cart: CartRecord | null
): CartSummary {
  if (!cart || cart.items.length === 0) {
    return {
      id: cart?.id ?? null,
      sessionId,
      items: [],
      itemCount: 0,
      uniqueItemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
      currency: "INR",
      hasUnavailableItems: false,
    };
  }

  const items: CartItemView[] = cart.items.map((item) => {
    const unitPrice = item.dish.price;
    const lineTotal = unitPrice * item.quantity;

    return {
      id: item.id,
      dishId: item.dish_id,
      quantity: item.quantity,
      dish: {
        id: item.dish.id,
        restaurant_id: item.dish.restaurant_id,
        name: item.dish.name,
        veg_type: item.dish.veg_type,
        jain_friendly: item.dish.jain_friendly,
        spice_level: item.dish.spice_level,
        allergens: item.dish.allergens,
        price: item.dish.price,
        prep_minutes: item.dish.prep_minutes,
        rating: item.dish.rating,
      },
      restaurant: item.dish.restaurant,
      unitPrice,
      lineTotal,
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryFee = 0;
  const total = subtotal + deliveryFee;
  const hasUnavailableItems = items.some((item) => !item.restaurant.is_open);

  return {
    id: cart.id,
    sessionId: cart.session_id,
    items,
    itemCount,
    uniqueItemCount: items.length,
    subtotal,
    deliveryFee,
    total,
    currency: "INR",
    hasUnavailableItems,
  };
}

/**
 * Retrieves the current cart for a session, recalculating prices from DB.
 */
export async function getCart(
  prisma: CartPrismaClient,
  sessionId: string
): Promise<CartSummary> {
  const cart = await prisma.cart.findUnique({
    where: { session_id: sessionId },
    include: CART_INCLUDE,
  });
  return buildCartSummary(sessionId, cart);
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Adds a dish to the cart after verifying dish existence and restaurant open status.
 */
export async function addToCart(
  prisma: CartPrismaClient,
  sessionId: string,
  input: Omit<AddToCartInput, "sessionId" | "replaceCart"> & {
    replaceCart?: boolean;
  },
  userId?: string | null
): Promise<CartSummary> {
  const dish = await prisma.dish.findUnique({
    where: { id: input.dishId },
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

  if (!dish) {
    throw new CommerceServiceError(
      404,
      "DISH_NOT_FOUND",
      `Dish "${input.dishId}" was not found.`
    );
  }

  if (!Number.isInteger(dish.price) || dish.price <= 0) {
    throw new CommerceServiceError(
      409,
      "INVALID_DISH_PRICE",
      `Dish "${dish.name}" currently has an unavailable price.`
    );
  }

  if (!dish.restaurant.is_open) {
    throw new CommerceServiceError(
      409,
      "RESTAURANT_CLOSED",
      `${dish.restaurant.name} is currently closed and cannot accept orders.`
    );
  }

  let cart: { id: string; session_id: string };
  try {
    cart = await prisma.cart.upsert({
      where: { session_id: sessionId },
      create: userId
        ? { session_id: sessionId, user_id: userId }
        : { session_id: sessionId },
      update: userId ? { user_id: userId } : {},
    });
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) {
      throw error;
    }
    const existingCart = await prisma.cart.findUnique({
      where: { session_id: sessionId },
    });
    if (!existingCart) throw error;
    cart = existingCart;
  }

  const populatedCart = await prisma.cart.findUnique({
    where: { session_id: sessionId },
    include: CART_INCLUDE,
  });
  const conflictingItem = populatedCart?.items.find((item) => {
    const existingRestId =
      item.dish.restaurant?.id ?? item.dish.restaurant_id;
    return existingRestId !== dish.restaurant.id;
  });
  if (conflictingItem) {
    if (input.replaceCart) {
      await prisma.cartItem.deleteMany({
        where: { cart_id: cart.id },
      });
    } else {
      const existingName =
        conflictingItem.dish.restaurant?.name ?? "another restaurant";
      throw new CommerceServiceError(
        409,
        "MULTIPLE_RESTAURANTS_NOT_ALLOWED",
        `Your cart already contains items from ${existingName}. Clear your cart or complete checkout before ordering from ${dish.restaurant.name}.`
      );
    }
  }

  const existingItem = await prisma.cartItem.findUnique({
    where: {
      cart_id_dish_id: {
        cart_id: cart.id,
        dish_id: dish.id,
      },
    },
  });

  const nextQuantity = (existingItem?.quantity ?? 0) + input.quantity;
  if (nextQuantity > MAX_ITEM_QUANTITY) {
    throw new CommerceServiceError(
      400,
      "MAX_QUANTITY_EXCEEDED",
      `Cannot add more than ${MAX_ITEM_QUANTITY} units of "${dish.name}" to the cart.`
    );
  }

  try {
    await prisma.cartItem.upsert({
      where: {
        cart_id_dish_id: {
          cart_id: cart.id,
          dish_id: dish.id,
        },
      },
      create: {
        cart_id: cart.id,
        dish_id: dish.id,
        quantity: nextQuantity,
      },
      update: {
        quantity: nextQuantity,
      },
    });
  } catch (error) {
    if (!isUniqueConstraintViolation(error)) {
      throw error;
    }
    const racedItem = await prisma.cartItem.findUnique({
      where: {
        cart_id_dish_id: {
          cart_id: cart.id,
          dish_id: dish.id,
        },
      },
    });
    const combinedQty = Math.min(
      MAX_ITEM_QUANTITY,
      (racedItem?.quantity ?? 0) + input.quantity
    );
    await prisma.cartItem.update({
      where: {
        cart_id_dish_id: {
          cart_id: cart.id,
          dish_id: dish.id,
        },
      },
      data: {
        quantity: combinedQty,
      },
    });
  }

  return getCart(prisma, sessionId);
}

/**
 * Updates the quantity of an existing cart item (removing it when quantity is 0).
 */
export async function updateCartItem(
  prisma: CartPrismaClient,
  sessionId: string,
  input: Omit<UpdateCartInput, "sessionId">
): Promise<CartSummary> {
  const cart = await prisma.cart.findUnique({
    where: { session_id: sessionId },
  });

  if (!cart) {
    throw new CommerceServiceError(
      404,
      "CART_NOT_FOUND",
      "Cart is empty or does not exist."
    );
  }

  const existingItem = await prisma.cartItem.findUnique({
    where: {
      cart_id_dish_id: {
        cart_id: cart.id,
        dish_id: input.dishId,
      },
    },
    include: {
      dish: {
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
      },
    },
  });

  if (!existingItem) {
    throw new CommerceServiceError(
      404,
      "CART_ITEM_NOT_FOUND",
      `Dish "${input.dishId}" is not in the cart.`
    );
  }

  if (input.quantity === 0) {
    await prisma.cartItem.deleteMany({
      where: {
        cart_id: cart.id,
        dish_id: input.dishId,
      },
    });
    return getCart(prisma, sessionId);
  }

  if (!existingItem.dish.restaurant.is_open) {
    throw new CommerceServiceError(
      409,
      "RESTAURANT_CLOSED",
      `${existingItem.dish.restaurant.name} is currently closed and cannot accept orders.`
    );
  }

  await prisma.cartItem.update({
    where: {
      cart_id_dish_id: {
        cart_id: cart.id,
        dish_id: input.dishId,
      },
    },
    data: {
      quantity: input.quantity,
    },
  });

  return getCart(prisma, sessionId);
}

/**
 * Removes a single dish from the cart, or clears the entire cart when dishId is omitted.
 */
export async function removeCartItem(
  prisma: CartPrismaClient,
  sessionId: string,
  dishId?: string
): Promise<CartSummary> {
  const cart = await prisma.cart.findUnique({
    where: { session_id: sessionId },
  });

  if (!cart) {
    if (dishId) {
      throw new CommerceServiceError(
        404,
        "CART_ITEM_NOT_FOUND",
        `Dish "${dishId}" is not in the cart.`
      );
    }
    return buildCartSummary(sessionId, null);
  }

  if (dishId) {
    const deleted = await prisma.cartItem.deleteMany({
      where: {
        cart_id: cart.id,
        dish_id: dishId,
      },
    });

    if (deleted.count === 0) {
      throw new CommerceServiceError(
        404,
        "CART_ITEM_NOT_FOUND",
        `Dish "${dishId}" is not in the cart.`
      );
    }
  } else {
    await prisma.cartItem.deleteMany({
      where: {
        cart_id: cart.id,
      },
    });
  }

  return getCart(prisma, sessionId);
}
