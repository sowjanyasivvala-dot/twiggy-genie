import {
  USER_SESSION_PREFIX,
  type AuthenticatedUser,
} from "@/lib/auth/session-shared";
import type { UpdateProfileInput } from "@/schemas/auth";
import { MAX_ITEM_QUANTITY } from "@/schemas/commerce";

export interface UserProfileRecord {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  default_city: string | null;
  default_address: string | null;
  diet_preference: string | null;
  allergen_preferences: string[];
  created_at: Date;
  updated_at: Date;
}

export interface UserProfileView {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  defaultCity: string | null;
  defaultAddress: string | null;
  dietPreference: "veg" | "egg" | "nonveg" | "jain" | null;
  allergenPreferences: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserProfilePrismaClient {
  userProfile: {
    findUnique: (args: {
      where: { id: string };
    }) => Promise<UserProfileRecord | null>;
    upsert: (args: {
      where: { id: string };
      create: {
        id: string;
        email: string;
        full_name: string;
      };
      update: {
        email?: string;
        full_name?: string;
      };
    }) => Promise<UserProfileRecord>;
    update: (args: {
      where: { id: string };
      data: {
        full_name?: string;
        phone?: string | null;
        default_city?: string | null;
        default_address?: string | null;
        diet_preference?: string | null;
        allergen_preferences?: string[];
      };
    }) => Promise<UserProfileRecord>;
  };
  cart?: {
    findUnique: (args: {
      where: { session_id: string };
      include?: { items: true };
    }) => Promise<{
      id: string;
      session_id: string;
      user_id: string | null;
      items?: Array<{ id: string; dish_id: string; quantity: number }>;
    } | null>;
    upsert: (args: {
      where: { session_id: string };
      create: { session_id: string; user_id: string };
      update: { user_id: string };
    }) => Promise<{ id: string; session_id: string; user_id: string | null }>;
  };
  cartItem?: {
    upsert: (args: {
      where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
      create: { cart_id: string; dish_id: string; quantity: number };
      update: { quantity: number };
    }) => Promise<unknown>;
    deleteMany: (args: {
      where: { cart_id: string };
    }) => Promise<{ count: number }>;
  };
  order?: {
    updateMany: (args: {
      where: { session_id: string; user_id: null };
      data: { user_id: string; session_id: string };
    }) => Promise<{ count: number }>;
  };
  conversation?: {
    updateMany: (args: {
      where: { session_id: string; user_id: null };
      data: { user_id: string; session_id: string };
    }) => Promise<{ count: number }>;
  };
  $transaction?: <T>(fn: (tx: UserProfilePrismaClient) => Promise<T>) => Promise<T>;
}

function normalizeDiet(
  val: string | null
): "veg" | "egg" | "nonveg" | "jain" | null {
  if (val === "veg" || val === "egg" || val === "nonveg" || val === "jain") {
    return val;
  }
  return null;
}

export function formatUserProfile(record: UserProfileRecord): UserProfileView {
  return {
    id: record.id,
    email: record.email,
    fullName: record.full_name,
    phone: record.phone,
    defaultCity: record.default_city,
    defaultAddress: record.default_address,
    dietPreference: normalizeDiet(record.diet_preference),
    allergenPreferences: record.allergen_preferences ?? [],
    createdAt: record.created_at.toISOString(),
    updatedAt: record.updated_at.toISOString(),
  };
}

/**
 * Ensures an authenticated Supabase Auth user has a corresponding row in `user_profiles`.
 */
export async function getOrCreateUserProfile(
  prisma: UserProfilePrismaClient,
  authUser: AuthenticatedUser
): Promise<UserProfileView> {
  const existing = await prisma.userProfile.findUnique({
    where: { id: authUser.id },
  });

  if (existing) {
    if (existing.email !== authUser.email) {
      const updated = await prisma.userProfile.update({
        where: { id: authUser.id },
        data: {
          ...(authUser.fullName ? { full_name: authUser.fullName } : {}),
        },
      });
      return formatUserProfile(updated);
    }
    return formatUserProfile(existing);
  }

  const fallbackName =
    authUser.fullName ||
    authUser.email.split("@")[0] ||
    "Twiggy Genie Guest";

  const created = await prisma.userProfile.upsert({
    where: { id: authUser.id },
    create: {
      id: authUser.id,
      email: authUser.email,
      full_name: fallbackName,
    },
    update: {
      email: authUser.email,
    },
  });

  return formatUserProfile(created);
}

/**
 * Updates editable account profile fields for an authenticated user.
 */
export async function updateUserProfile(
  prisma: UserProfilePrismaClient,
  authUser: AuthenticatedUser,
  input: UpdateProfileInput
): Promise<UserProfileView> {
  await getOrCreateUserProfile(prisma, authUser);

  const updated = await prisma.userProfile.update({
    where: { id: authUser.id },
    data: {
      full_name: input.fullName.trim(),
      ...(input.phone !== undefined
        ? { phone: input.phone ? input.phone.trim() : null }
        : {}),
      ...(input.defaultCity !== undefined
        ? { default_city: input.defaultCity ? input.defaultCity.trim() : null }
        : {}),
      ...(input.defaultAddress !== undefined
        ? {
            default_address: input.defaultAddress
              ? input.defaultAddress.trim()
              : null,
          }
        : {}),
      ...(input.dietPreference !== undefined
        ? { diet_preference: input.dietPreference ?? null }
        : {}),
      ...(input.allergenPreferences !== undefined
        ? {
            allergen_preferences: Array.from(
              new Set(
                input.allergenPreferences
                  .map((a) => a.trim().toLowerCase())
                  .filter(Boolean)
              )
            ),
          }
        : {}),
    },
  });

  return formatUserProfile(updated);
}

/**
 * Safely migrates unowned guest cart items, orders, and AI conversations into
 * the newly authenticated user's account without ever overwriting existing data.
 */
export async function claimGuestDataForUser(
  prisma: UserProfilePrismaClient,
  authUser: AuthenticatedUser,
  guestSessionId: string
): Promise<{
  migratedOrders: number;
  migratedConversations: number;
  migratedCartItems: number;
}> {
  await getOrCreateUserProfile(prisma, authUser);
  const userSessionId = `${USER_SESSION_PREFIX}${authUser.id}`;

  const runClaim = async (tx: UserProfilePrismaClient) => {
    let migratedOrders = 0;
    let migratedConversations = 0;
    let migratedCartItems = 0;

    if (tx.order) {
      const orderRes = await tx.order.updateMany({
        where: { session_id: guestSessionId, user_id: null },
        data: { user_id: authUser.id, session_id: userSessionId },
      });
      migratedOrders = orderRes.count;
    }

    if (tx.conversation) {
      const convRes = await tx.conversation.updateMany({
        where: { session_id: guestSessionId, user_id: null },
        data: { user_id: authUser.id, session_id: userSessionId },
      });
      migratedConversations = convRes.count;
    }

    if (tx.cart && tx.cartItem) {
      const guestCart = await tx.cart.findUnique({
        where: { session_id: guestSessionId },
        include: { items: true },
      });

      if (
        guestCart &&
        guestCart.user_id === null &&
        guestCart.items &&
        guestCart.items.length > 0
      ) {
        const userCart = await tx.cart.upsert({
          where: { session_id: userSessionId },
          create: { session_id: userSessionId, user_id: authUser.id },
          update: { user_id: authUser.id },
        });
        const existingUserCart = await tx.cart.findUnique({
          where: { session_id: userSessionId },
          include: { items: true },
        });
        const existingQtyByDish = new Map(
          (existingUserCart?.items ?? []).map((item) => [
            item.dish_id,
            item.quantity,
          ])
        );

        for (const item of guestCart.items) {
          const prevQty = existingQtyByDish.get(item.dish_id) ?? 0;
          const nextQty = Math.min(MAX_ITEM_QUANTITY, prevQty + item.quantity);
          await tx.cartItem.upsert({
            where: {
              cart_id_dish_id: {
                cart_id: userCart.id,
                dish_id: item.dish_id,
              },
            },
            create: {
              cart_id: userCart.id,
              dish_id: item.dish_id,
              quantity: nextQty,
            },
            update: { quantity: nextQty },
          });
          migratedCartItems += item.quantity;
        }

        await tx.cartItem.deleteMany({
          where: { cart_id: guestCart.id },
        });
      }
    }

    return { migratedOrders, migratedConversations, migratedCartItems };
  };

  if (prisma.$transaction) {
    return prisma.$transaction(runClaim);
  }
  return runClaim(prisma);
}
