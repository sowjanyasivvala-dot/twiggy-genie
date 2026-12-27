// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAgentChat } from "@/agents/agent-handler";
import {
  handleCreateConversation,
  handleListConversations,
} from "@/agents/conversation-handlers";
import {
  ConversationMemoryStore,
  type ConversationPrismaRow,
} from "@/agents/conversation-memory";
import { DEFAULT_GEMINI_MODEL, type GeminiModelClient } from "@/agents/gemini-client";
import { CartProvider } from "@/components/commerce/CartProvider";
import { Navbar } from "@/components/layout/Navbar";
import { formatUserSessionId } from "@/lib/auth/session-guard";
import { normalizeSupabaseProjectUrl } from "@/lib/supabase/config";
import type { AuthenticatedUser } from "@/lib/supabase/server";
import {
  ClaimGuestSchema,
  ForgotPasswordSchema,
  LoginSchema,
  ResetPasswordSchema,
  SignUpSchema,
  UpdateProfileSchema,
} from "@/schemas/auth";
import { addToCart } from "@/services/cart-service";
import {
  handleGetCart,
  handleGetOrder,
  handleGetRestaurantMenu,
  handleListOrders,
} from "@/services/commerce-handlers";
import {
  handleClaimGuestSession,
  handleGetProfile,
  handleUpdateProfile,
} from "@/services/profile-handlers";
import type { UserProfileRecord } from "@/services/user-profile-service";
import SignUpPage from "@/app/signup/page";
import LoginPage from "@/app/login/page";
import ForgotPasswordPage from "@/app/forgot-password/page";
import ResetPasswordPage from "@/app/reset-password/page";
import ProfilePage from "@/app/profile/page";
import OrdersPage from "@/app/orders/page";

const pushMock = vi.fn();
const refreshMock = vi.fn();

const mockSupabaseClient = {
  auth: {
    signUp: vi.fn(),
    resend: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    getSession: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(() => ({
      data: { subscription: { unsubscribe: vi.fn() } },
    })),
    signOut: vi.fn(),
  },
};

const mockOptionalAuthState = {
  user: null as AuthenticatedUser | null,
  profile: null as {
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
  } | null,
  loadingAuth: false,
  authConfigured: true,
  sessionExpiredNotice: null as string | null,
  refreshProfile: vi.fn(async () => null),
  setProfile: vi.fn(),
  signOut: vi.fn(async () => {}),
  clearSessionExpiredNotice: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => mockSupabaseClient,
}));

vi.mock("@/components/auth/AuthProvider", () => ({
  useOptionalAuth: () => mockOptionalAuthState,
  useAuth: () => mockOptionalAuthState,
}));

const USER_A: AuthenticatedUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "aarav@example.com",
  fullName: "Aarav Sharma",
  emailConfirmed: true,
};

const USER_B: AuthenticatedUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "meera@example.com",
  fullName: "Meera Nair",
  emailConfirmed: true,
};

function createUserMockPrisma() {
  const profiles = new Map<string, UserProfileRecord>();
  const carts = new Map<
    string,
    { id: string; session_id: string; user_id: string | null }
  >();
  const cartItems = new Map<
    string,
    { id: string; cart_id: string; dish_id: string; quantity: number }
  >();
  const orders = new Map<
    string,
    {
      id: string;
      session_id: string;
      user_id: string | null;
      idempotency_key: string | null;
      status: "confirmed";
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
  >();
  const conversations = new Map<string, ConversationPrismaRow>();

  const testDish = {
    id: "D0001",
    restaurant_id: "R001",
    name: "Mysore Masala Dosa",
    veg_type: "veg" as const,
    jain_friendly: false,
    spice_level: 3,
    allergens: [],
    price: 150,
    prep_minutes: 10,
    rating: 4.7,
    restaurant: {
      id: "R001",
      name: "Chaat Hub 1",
      city: "Bengaluru",
      cuisine: "South Indian",
      is_open: true,
      open_hours: "08:00-23:00",
    },
  };

  let seq = 1;

  const prisma = {
    userProfile: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        profiles.get(where.id) ?? null,
      upsert: async ({
        where,
        create,
      }: {
        where: { id: string };
        create: { id: string; email: string; full_name: string };
      }) => {
        const existing = profiles.get(where.id);
        if (existing) return existing;
        const created: UserProfileRecord = {
          id: create.id,
          email: create.email,
          full_name: create.full_name,
          phone: null,
          default_city: null,
          default_address: null,
          diet_preference: null,
          allergen_preferences: [],
          created_at: new Date(),
          updated_at: new Date(),
        };
        profiles.set(created.id, created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const existing = profiles.get(where.id);
        if (!existing) throw new Error("Not found");
        const updated: UserProfileRecord = {
          ...existing,
          ...(typeof data.full_name === "string"
            ? { full_name: data.full_name }
            : {}),
          ...(data.phone !== undefined
            ? { phone: data.phone as string | null }
            : {}),
          ...(data.default_city !== undefined
            ? { default_city: data.default_city as string | null }
            : {}),
          ...(data.default_address !== undefined
            ? { default_address: data.default_address as string | null }
            : {}),
          ...(data.diet_preference !== undefined
            ? { diet_preference: data.diet_preference as string | null }
            : {}),
          ...(Array.isArray(data.allergen_preferences)
            ? { allergen_preferences: data.allergen_preferences as string[] }
            : {}),
          updated_at: new Date(),
        };
        profiles.set(where.id, updated);
        return updated;
      },
    },
    dish: {
      findMany: async () => [testDish],
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === testDish.id ? testDish : null,
    },
    restaurant: {
      findMany: async () => [
        {
          ...testDish.restaurant,
          description: "Fresh dosas",
          lat: 12.97,
          lng: 77.59,
          rating: 4.7,
          price_band: 2,
          _count: { dishes: 1 },
        },
      ],
      count: async () => 1,
      findUnique: async () => testDish.restaurant,
    },
    cart: {
      findUnique: async ({ where }: { where: { session_id: string } }) => {
        const c = carts.get(where.session_id);
        if (!c) return null;
        const items = Array.from(cartItems.values())
          .filter((ci) => ci.cart_id === c.id)
          .map((ci) => ({ ...ci, dish: testDish }));
        return { ...c, items };
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { session_id: string };
        create: { session_id: string; user_id?: string | null };
        update: { user_id?: string | null };
      }) => {
        const existing = carts.get(where.session_id);
        if (existing) {
          if (update.user_id !== undefined) existing.user_id = update.user_id;
          return existing;
        }
        const created = {
          id: `cart_${seq++}`,
          session_id: create.session_id,
          user_id: create.user_id ?? null,
        };
        carts.set(create.session_id, created);
        return created;
      },
    },
    cartItem: {
      findUnique: async ({
        where,
      }: {
        where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
      }) => {
        const key = `${where.cart_id_dish_id.cart_id}:${where.cart_id_dish_id.dish_id}`;
        const row = cartItems.get(key);
        return row ? { ...row, dish: testDish } : null;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
        create: { cart_id: string; dish_id: string; quantity: number };
        update: { quantity: number };
      }) => {
        const key = `${where.cart_id_dish_id.cart_id}:${where.cart_id_dish_id.dish_id}`;
        const existing = cartItems.get(key);
        if (existing) {
          existing.quantity = update.quantity;
          return existing;
        }
        const created = { id: `ci_${seq++}`, ...create };
        cartItems.set(key, created);
        return created;
      },
      update: async () => ({}),
      deleteMany: async ({
        where,
      }: {
        where: { cart_id: string; dish_id?: string };
      }) => {
        let count = 0;
        for (const [k, row] of Array.from(cartItems.entries())) {
          if (row.cart_id !== where.cart_id) continue;
          if (where.dish_id && row.dish_id !== where.dish_id) continue;
          cartItems.delete(k);
          count += 1;
        }
        return { count };
      },
    },
    order: {
      findUnique: async ({ where }: { where: { id?: string } }) =>
        where.id ? (orders.get(where.id) ?? null) : null,
      findMany: async ({
        where,
      }: {
        where: { session_id: string };
      }) =>
        Array.from(orders.values()).filter(
          (o) => o.session_id === where.session_id
        ),
      count: async ({ where }: { where: { session_id: string } }) =>
        Array.from(orders.values()).filter(
          (o) => o.session_id === where.session_id
        ).length,
      updateMany: async ({
        where,
        data,
      }: {
        where: { session_id: string; user_id: null };
        data: { user_id: string; session_id: string };
      }) => {
        let count = 0;
        for (const order of orders.values()) {
          if (
            order.session_id === where.session_id &&
            order.user_id === null
          ) {
            order.session_id = data.session_id;
            order.user_id = data.user_id;
            count += 1;
          }
        }
        return { count };
      },
    },
    conversation: {
      findMany: async ({ where }: { where: { session_id: string } }) =>
        Array.from(conversations.values()).filter(
          (c) => c.session_id === where.session_id
        ),
      findFirst: async ({
        where,
      }: {
        where: { id?: string; session_id: string };
      }) => {
        for (const c of conversations.values()) {
          if (c.session_id !== where.session_id) continue;
          if (where.id && c.id !== where.id) continue;
          return c;
        }
        return null;
      },
      create: async ({
        data,
      }: {
        data: {
          session_id: string;
          user_id?: string | null;
          title: string;
          diet_preference?: string | null;
          budget_preference?: number | null;
          allergen_preferences?: string[];
        };
      }) => {
        const created: ConversationPrismaRow = {
          id: `conv_${seq++}`,
          session_id: data.session_id,
          user_id: data.user_id ?? null,
          title: data.title,
          diet_preference: data.diet_preference ?? null,
          budget_preference: data.budget_preference ?? null,
          allergen_preferences: data.allergen_preferences ?? [],
          last_query: null,
          last_preferences: null,
          last_recommendations: null,
          last_menu: null,
          last_order_id: null,
          pending_order_confirmation: false,
          created_at: new Date(),
          updated_at: new Date(),
          messages: [],
          _count: { messages: 0 },
        };
        conversations.set(created.id, created);
        return created;
      },
      update: async ({ where }: { where: { id: string } }) =>
        conversations.get(where.id)!,
      deleteMany: async () => ({ count: 0 }),
      updateMany: async ({
        where,
        data,
      }: {
        where: { session_id: string; user_id: null };
        data: { user_id: string; session_id: string };
      }) => {
        let count = 0;
        for (const c of conversations.values()) {
          if (c.session_id === where.session_id && c.user_id === null) {
            c.session_id = data.session_id;
            c.user_id = data.user_id;
            count += 1;
          }
        }
        return { count };
      },
    },
    conversationMessage: {
      create: async () => ({
        id: `msg_${seq++}`,
        conversation_id: "conv_1",
        role: "user",
        content: "",
        metadata: null,
        created_at: new Date(),
      }),
    },
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  };

  return { prisma, profiles, carts, orders, conversations };
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("twiggy_genie_cart_session_v1", "web_guest_1");
  pushMock.mockReset();
  refreshMock.mockReset();
  Object.values(mockSupabaseClient.auth).forEach((fn) => {
    if (typeof fn === "function" && "mockReset" in fn) {
      (fn as ReturnType<typeof vi.fn>).mockReset();
    }
  });
  mockSupabaseClient.auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  mockOptionalAuthState.user = null;
  mockOptionalAuthState.profile = null;
  mockOptionalAuthState.loadingAuth = false;
  mockOptionalAuthState.sessionExpiredNotice = null;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Phase 15: Auth validation schemas & server session isolation", () => {
  it("validates sign up, login, password reset, profile update, and guest claim schemas", () => {
    expect(
      SignUpSchema.safeParse({
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        password: "Password123",
        confirmPassword: "Password123",
      }).success
    ).toBe(true);

    expect(
      SignUpSchema.safeParse({
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        password: "Password123",
        confirmPassword: "Mismatch123",
      }).success
    ).toBe(false);

    expect(
      LoginSchema.safeParse({ email: "invalid-email", password: "" }).success
    ).toBe(false);
    expect(
      ForgotPasswordSchema.safeParse({ email: "user@example.com" }).success
    ).toBe(true);
    expect(
      ResetPasswordSchema.safeParse({
        password: "NewPassword123",
        confirmPassword: "NewPassword123",
      }).success
    ).toBe(true);
    expect(
      UpdateProfileSchema.safeParse({
        fullName: "Aarav S.",
        defaultCity: "Bengaluru",
        dietPreference: "veg",
        allergenPreferences: ["peanut"],
      }).success
    ).toBe(true);
    expect(
      ClaimGuestSchema.safeParse({ guestSessionId: "usr_blocked" }).success
    ).toBe(false);

    expect(
      normalizeSupabaseProjectUrl("https://example.supabase.co/rest/v1/")
    ).toBe("https://example.supabase.co");
    expect(normalizeSupabaseProjectUrl("invalid_not_a_url")).toBeNull();
  });

  it("supports profile GET/PATCH, rejects unauthenticated profile calls, and claims guest cart/orders/chats on login", async () => {
    const { prisma, orders, conversations } = createUserMockPrisma();

    // Unauthenticated -> 401
    const unauthGet = await handleGetProfile(
      new Request("http://localhost/api/profile"),
      { prisma: prisma as never, getUser: async () => null }
    );
    expect(unauthGet.status).toBe(401);

    // Authenticated GET creates profile automatically
    const authGet = await handleGetProfile(
      new Request("http://localhost/api/profile"),
      { prisma: prisma as never, getUser: async () => USER_A }
    );
    expect(authGet.status).toBe(200);
    const getBody = await authGet.json();
    expect(getBody.profile.fullName).toBe("Aarav Sharma");
    expect(getBody.profile.email).toBe("aarav@example.com");

    // PATCH updates profile name, city, and dietary rules
    const patchRes = await handleUpdateProfile(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Aarav K. Sharma",
          defaultCity: "Bengaluru",
          defaultAddress: "Indiranagar 100ft Rd",
          dietPreference: "veg",
          allergenPreferences: ["dairy", "peanut"],
        }),
      }),
      { prisma: prisma as never, getUser: async () => USER_A }
    );
    expect(patchRes.status).toBe(200);
    const patchBody = await patchRes.json();
    expect(patchBody.profile.fullName).toBe("Aarav K. Sharma");
    expect(patchBody.profile.defaultCity).toBe("Bengaluru");
    expect(patchBody.profile.allergenPreferences).toEqual(["dairy", "peanut"]);

    // Seed historical guest cart, order, and conversation before login claim
    await addToCart(prisma as never, "web_guest_claim", {
      dishId: "D0001",
      quantity: 2,
    });
    orders.set("ORD-GUEST-1", {
      id: "ORD-GUEST-1",
      session_id: "web_guest_claim",
      user_id: null,
      idempotency_key: null,
      status: "confirmed",
      customer_name: null,
      delivery_address: null,
      notes: null,
      subtotal: 300,
      delivery_fee: 0,
      total: 300,
      estimated_eta_minutes: 25,
      created_at: new Date(),
      updated_at: new Date(),
      items: [],
    });
    conversations.set("conv_guest_1", {
      id: "conv_guest_1",
      session_id: "web_guest_claim",
      user_id: null,
      title: "Guest chat",
      diet_preference: null,
      budget_preference: null,
      allergen_preferences: [],
      last_query: null,
      last_preferences: null,
      last_recommendations: null,
      last_menu: null,
      last_order_id: null,
      pending_order_confirmation: false,
      created_at: new Date(),
      updated_at: new Date(),
      messages: [],
      _count: { messages: 0 },
    });

    const claimRes = await handleClaimGuestSession(
      new Request("http://localhost/api/auth/claim-guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestSessionId: "web_guest_claim" }),
      }),
      { prisma: prisma as never, getUser: async () => USER_A }
    );
    expect(claimRes.status).toBe(200);
    const claimBody = await claimRes.json();
    expect(claimBody.claimed).toEqual({
      migratedOrders: 1,
      migratedConversations: 1,
      migratedCartItems: 2,
    });

    // User A's canonical session now has the migrated cart and order
    const userCartRes = await handleGetCart(
      new Request(
        `http://localhost/api/cart?sessionId=${encodeURIComponent(
          formatUserSessionId(USER_A.id)
        )}`
      ),
      prisma as never,
      async () => USER_A
    );
    const userCartBody = await userCartRes.json();
    expect(userCartBody.cart.itemCount).toBe(2);
    expect(userCartBody.cart.total).toBe(300);
  });

  it("blocks unauthorized and cross-user access to carts, orders, conversations, and AI chat while preserving guest sessions", async () => {
    const { prisma, orders } = createUserMockPrisma();
    const userASession = formatUserSessionId(USER_A.id);

    orders.set("ORD-PRIVATE-A", {
      id: "ORD-PRIVATE-A",
      session_id: userASession,
      user_id: USER_A.id,
      idempotency_key: null,
      status: "confirmed",
      customer_name: "Aarav",
      delivery_address: "Bengaluru",
      notes: null,
      subtotal: 150,
      delivery_fee: 0,
      total: 150,
      estimated_eta_minutes: 25,
      created_at: new Date(),
      updated_at: new Date(),
      items: [],
    });

    // Create conversation as User A
    const createConvRes = await handleCreateConversation(
      new Request("http://localhost/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: userASession,
          title: "Private Veg Chat",
        }),
      }),
      prisma as never,
      async () => USER_A
    );
    expect(createConvRes.status).toBe(201);

    // Unauthenticated request to User A's cart & restaurant menu -> 401
    const unauthMenu = await handleGetRestaurantMenu(
      new Request("http://localhost/api/restaurants/R001/menu"),
      "R001",
      prisma as never,
      async () => null
    );
    expect(unauthMenu.status).toBe(401);

    const unauthCart = await handleGetCart(
      new Request(
        `http://localhost/api/cart?sessionId=${encodeURIComponent(userASession)}`
      ),
      prisma as never,
      async () => null
    );
    expect(unauthCart.status).toBe(401);

    // User B requesting User A's cart, orders, conversations, and chat -> 403
    const crossCart = await handleGetCart(
      new Request(
        `http://localhost/api/cart?sessionId=${encodeURIComponent(userASession)}`
      ),
      prisma as never,
      async () => USER_B
    );
    expect(crossCart.status).toBe(403);

    const crossOrderList = await handleListOrders(
      new Request(
        `http://localhost/api/orders?sessionId=${encodeURIComponent(userASession)}`
      ),
      prisma as never,
      async () => USER_B
    );
    expect(crossOrderList.status).toBe(403);

    const crossOrderDetail = await handleGetOrder(
      new Request("http://localhost/api/orders/ORD-PRIVATE-A"),
      "ORD-PRIVATE-A",
      prisma as never,
      async () => USER_B
    );
    expect(crossOrderDetail.status).toBe(403);

    const crossConvs = await handleListConversations(
      new Request(
        `http://localhost/api/conversations?sessionId=${encodeURIComponent(userASession)}`
      ),
      prisma as never,
      async () => USER_B
    );
    expect(crossConvs.status).toBe(403);

    const crossAgent = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: userASession,
          message: "Show my private recommendations",
        }),
      }),
      { prisma: prisma as never, getUser: async () => USER_B }
    );
    expect(crossAgent.status).toBe(403);

    // Existing Gemini & MCP agent path continues working cleanly for User A and guests
    const geminiMock: GeminiModelClient = {
      model: DEFAULT_GEMINI_MODEL,
      generateContent: async () => ({
        text: "Found Mysore Masala Dosa for ₹150 in Bengaluru.",
      }),
    };
    const guestAgent = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "web_guest_preserved",
          message: "Suggest South Indian food in Bengaluru",
        }),
      }),
      {
        prisma: prisma as never,
        geminiClient: geminiMock,
        memoryStore: new ConversationMemoryStore(),
      }
    );
    expect(guestAgent.status).toBe(200);
  });
});

describe("Phase 15: Frontend Navbar & Auth Pages", () => {
  it("renders Login/Sign Up in navbar when logged out and User Profile Dropdown when logged in", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          cart: {
            id: null,
            sessionId: "web_guest_1",
            items: [],
            itemCount: 0,
            uniqueItemCount: 0,
            subtotal: 0,
            deliveryFee: 0,
            total: 0,
            currency: "INR",
            hasUnavailableItems: false,
          },
        }),
        { status: 200 }
      )
    );

    const { rerender } = render(
      <CartProvider>
        <Navbar />
      </CartProvider>
    );

    expect(screen.getByRole("link", { name: /Login/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Sign Up/i })).toBeTruthy();

    // Mobile toggle reveals mobile navigation auth buttons
    fireEvent.click(screen.getByRole("button", { name: /Toggle mobile menu/i }));
    expect(screen.getByLabelText("Mobile navigation")).toBeTruthy();

    // Switch to authenticated state
    mockOptionalAuthState.user = USER_A;
    mockOptionalAuthState.profile = {
      id: USER_A.id,
      email: USER_A.email,
      fullName: "Aarav Sharma",
      phone: null,
      defaultCity: "Bengaluru",
      defaultAddress: null,
      dietPreference: "veg",
      allergenPreferences: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    rerender(
      <CartProvider>
        <Navbar />
      </CartProvider>
    );

    const menuTrigger = screen.getByRole("button", { name: /Aarav Sharma/i });
    fireEvent.click(menuTrigger);

    expect(screen.getByRole("menuitem", { name: /My Profile/i })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /My Orders/i })).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: /Chat History/i })
    ).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Logout/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: /Logout/i }));
    await waitFor(() => {
      expect(mockOptionalAuthState.signOut).toHaveBeenCalledTimes(1);
    });
  });

  it("handles Sign Up verification flow, Login, Forgot Password, Reset Password, Profile updates, and My Orders", async () => {
    // 1. Sign Up flow -> shows email verification prompt
    mockSupabaseClient.auth.signUp.mockResolvedValueOnce({
      data: { user: { id: USER_A.id, identities: [{}] } },
      error: null,
    });
    const { unmount: unmountSignup } = render(<SignUpPage />);
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Aarav Sharma" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "StrongPass123" },
    });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), {
      target: { value: "StrongPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText(/Verify your email address/i)).toBeTruthy();
    });
    unmountSignup();

    // 2. Login flow -> calls Supabase signInWithPassword and navigates to /profile
    mockSupabaseClient.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: { id: USER_A.id } },
      error: null,
    });
    const { unmount: unmountLogin } = render(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "StrongPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Log In$/i }));
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/profile");
    });
    unmountLogin();

    // 3. Forgot password flow
    mockSupabaseClient.auth.resetPasswordForEmail.mockResolvedValueOnce({
      data: {},
      error: null,
    });
    const { unmount: unmountForgot } = render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Send Recovery Link/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Recovery email sent/i)).toBeTruthy();
    });
    unmountForgot();

    // 4. Reset password flow
    mockSupabaseClient.auth.getSession.mockResolvedValueOnce({
      data: { session: { access_token: "recovery-token" } },
      error: null,
    });
    mockSupabaseClient.auth.updateUser.mockResolvedValueOnce({
      data: { user: { id: USER_A.id } },
      error: null,
    });
    const { unmount: unmountReset } = render(<ResetPasswordPage />);
    await waitFor(() => {
      expect(screen.getByLabelText(/^New Password$/i)).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: "UpdatedPass123" },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: "UpdatedPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Update Password/i }));
    await waitFor(() => {
      expect(screen.getByText(/Password updated/i)).toBeTruthy();
    });
    unmountReset();

    // 5. Profile edit & save flow
    mockOptionalAuthState.user = USER_A;
    mockOptionalAuthState.profile = {
      id: USER_A.id,
      email: USER_A.email,
      fullName: "Aarav Sharma",
      phone: null,
      defaultCity: "Bengaluru",
      defaultAddress: null,
      dietPreference: "veg",
      allergenPreferences: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (input) => {
        const url = String(input);
        if (url === "/api/profile") {
          return new Response(
            JSON.stringify({
              profile: {
                ...mockOptionalAuthState.profile!,
                fullName: "Aarav Updated",
              },
            }),
            { status: 200 }
          );
        }
        if (url.startsWith("/api/cart")) {
          return new Response(
            JSON.stringify({
              cart: {
                id: null,
                sessionId: formatUserSessionId(USER_A.id),
                items: [],
                itemCount: 0,
                uniqueItemCount: 0,
                subtotal: 0,
                deliveryFee: 0,
                total: 0,
                currency: "INR",
                hasUnavailableItems: false,
              },
            }),
            { status: 200 }
          );
        }
        if (url.startsWith("/api/orders")) {
          return new Response(
            JSON.stringify({
              orders: [
                {
                  id: "ORD-USER-1",
                  sessionId: formatUserSessionId(USER_A.id),
                  userId: USER_A.id,
                  idempotencyKey: null,
                  status: "confirmed",
                  customerName: "Aarav",
                  deliveryAddress: "Bengaluru",
                  notes: null,
                  subtotal: 150,
                  deliveryFee: 0,
                  total: 150,
                  currency: "INR",
                  estimatedEtaMinutes: 25,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                  items: [
                    {
                      id: "oi_1",
                      dishId: "D0001",
                      restaurantId: "R001",
                      dishName: "Mysore Masala Dosa",
                      restaurantName: "Chaat Hub 1",
                      unitPrice: 150,
                      quantity: 1,
                      lineTotal: 150,
                      prepMinutes: 10,
                    },
                  ],
                },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      }
    );

    const { unmount: unmountProfile } = render(<ProfilePage />);
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Aarav Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Profile/i }));
    await waitFor(() => {
      expect(screen.getByText(/Profile saved successfully/i)).toBeTruthy();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/profile",
      expect.objectContaining({ method: "PATCH" })
    );
    unmountProfile();

    // 6. My Orders page renders user-specific orders
    render(
      <CartProvider>
        <OrdersPage />
      </CartProvider>
    );
    await waitFor(() => {
      expect(screen.getByText(/Order ORD-USER-1/i)).toBeTruthy();
      expect(screen.getByText(/1x Mysore Masala Dosa/i)).toBeTruthy();
    });
  });
});
