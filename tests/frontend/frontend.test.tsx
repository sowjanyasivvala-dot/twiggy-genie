// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentChat } from "@/components/agent/AgentChat";
import { FloatingGenieWidget } from "@/components/agent/FloatingGenieWidget";
import { CartDrawer } from "@/components/commerce/CartDrawer";
import { CartPanel } from "@/components/commerce/CartPanel";
import { CartProvider } from "@/components/commerce/CartProvider";
import { OrderTracker } from "@/components/commerce/OrderTracker";
import { RestaurantExplorer } from "@/components/commerce/RestaurantExplorer";
import { RestaurantMenuView } from "@/components/commerce/RestaurantMenuView";
import { HomeExperience } from "@/components/home/HomeExperience";
import { Navbar } from "@/components/layout/Navbar";
import { resolveFoodMedia } from "@/lib/food-media";

const pushMock = vi.fn();

const mockAuthState = {
  user: {
    id: "user_frontend_1",
    email: "frontend@example.com",
    fullName: "Frontend Diner",
    emailConfirmed: true,
  } as {
    id: string;
    email: string;
    fullName: string | null;
    emailConfirmed: boolean;
  } | null,
  profile: null,
  loadingAuth: false,
  authConfigured: true,
  sessionExpiredNotice: null,
  refreshProfile: vi.fn(async () => null),
  setProfile: vi.fn(),
  signOut: vi.fn(async () => {}),
  clearSessionExpiredNotice: vi.fn(),
};

vi.mock("@/components/auth/AuthProvider", () => ({
  useOptionalAuth: () => mockAuthState,
  useAuth: () => mockAuthState,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: "R001" }),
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

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const { priority: _priority, ...imgProps } = props;
    void _priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={imgProps.alt ?? ""} {...imgProps} />;
  },
}));

const SAMPLE_RESTAURANT = {
  id: "R001",
  name: "Chaat Hub 1",
  city: "Bengaluru",
  cuisine: "South Indian",
  description: "South Indian favourites in Bengaluru, cooked fresh.",
  lat: 13.04221,
  lng: 77.61355,
  rating: 4.7,
  open_hours: "10:00-23:00",
  is_open: true,
  price_band: 2,
};

const SAMPLE_DISH = {
  id: "D0001",
  restaurant_id: "R001",
  name: "Mysore Masala Dosa",
  veg_type: "veg" as const,
  jain_friendly: false,
  spice_level: 4,
  allergens: [],
  price: 135,
  prep_minutes: 10,
  rating: 4.7,
};

function makeEmptyCart(sessionId = "web_test_1") {
  return {
    id: null,
    sessionId,
    items: [],
    itemCount: 0,
    uniqueItemCount: 0,
    subtotal: 0,
    deliveryFee: 0,
    total: 0,
    currency: "INR" as const,
    hasUnavailableItems: false,
  };
}

function makePopulatedCart(qty = 1, sessionId = "web_test_1") {
  return {
    id: "cart_1",
    sessionId,
    items: [
      {
        id: "ci_1",
        dishId: "D0001",
        quantity: qty,
        dish: SAMPLE_DISH,
        restaurant: {
          id: SAMPLE_RESTAURANT.id,
          name: SAMPLE_RESTAURANT.name,
          city: SAMPLE_RESTAURANT.city,
          is_open: true,
          open_hours: "10:00-23:00",
        },
        unitPrice: 135,
        lineTotal: 135 * qty,
      },
    ],
    itemCount: qty,
    uniqueItemCount: 1,
    subtotal: 135 * qty,
    deliveryFee: 0,
    total: 135 * qty,
    currency: "INR" as const,
    hasUnavailableItems: false,
  };
}

beforeEach(() => {
    mockAuthState.user = {
      id: "user_frontend_1",
      email: "frontend@example.com",
      fullName: "Frontend Diner",
      emailConfirmed: true,
    };
    window.localStorage.clear();
    window.localStorage.setItem("twiggy_genie_cart_session_v1", "web_test_1");
  pushMock.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Phase 8 Frontend UI", () => {
  it("renders the homepage with hero, categories, popular restaurants, and trending dishes", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/cart")) {
        return new Response(JSON.stringify({ cart: makeEmptyCart() }), { status: 200 });
      }
      if (url.startsWith("/api/restaurants")) {
        return new Response(
          JSON.stringify({
            restaurants: [{ ...SAMPLE_RESTAURANT, dishCount: 25 }],
            pagination: { page: 1, limit: 6, total: 1, totalPages: 1 },
            filters: { cities: ["Bengaluru"], cuisines: ["South Indian"] },
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/recommend")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            query: "top rated popular dishes under 400",
            parsedIntent: {
              label: "discover_food",
              confidence: 0.9,
              matchedCatalogIntentIds: [],
              isAmbiguous: false,
              clarifyingQuestion: null,
            },
            extractedPreferences: {
              foodKeywords: [],
              cuisines: [],
              vegType: null,
              jainFriendly: null,
              excludedAllergens: [],
              maxBudget: 400,
              budgetTier: null,
              spicePreference: null,
              mealType: null,
              city: null,
              dietaryTags: [],
              partySize: null,
              maxPrepMinutes: null,
            },
            recommendations: [
              {
                rank: 1,
                matchScore: 95,
                reason: "Popular South Indian pick from Chaat Hub 1.",
                matchedFactors: ["Vegetarian"],
                estimatedTotalForParty: null,
                restaurant: SAMPLE_RESTAURANT,
                dish: SAMPLE_DISH,
              },
            ],
            pagination: { page: 1, limit: 6, total: 1, totalPages: 1 },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <HomeExperience />
      </CartProvider>
    );

    expect(screen.getByText(/Your cravings\. Your rules\./i)).toBeTruthy();
    expect(screen.getByText("Explore by Cuisine")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Chaat Hub 1")).toBeTruthy();
      expect(screen.getByText("Mysore Masala Dosa")).toBeTruthy();
    });

    // Submitting hero search navigates to /assistant?q=...
    const searchInput = screen.getByLabelText(/Search cravings/i);
    fireEvent.change(searchInput, { target: { value: "spicy veg dosa" } });
    fireEvent.submit(searchInput.closest("form")!);
    expect(pushMock).toHaveBeenCalledWith("/assistant?q=spicy%20veg%20dosa");
  });

  it("renders restaurant listing and menu with add-to-cart and quantity controls", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.startsWith("/api/cart") && method === "GET") {
        return new Response(JSON.stringify({ cart: makeEmptyCart() }), { status: 200 });
      }
      if (url === "/api/cart" && method === "POST") {
        return new Response(JSON.stringify({ cart: makePopulatedCart(1) }), { status: 200 });
      }
      if (url === "/api/cart" && method === "PATCH") {
        return new Response(JSON.stringify({ cart: makePopulatedCart(2) }), { status: 200 });
      }
      if (url.startsWith("/api/restaurants/R001/menu")) {
        return new Response(
          JSON.stringify({
            restaurant: SAMPLE_RESTAURANT,
            dishes: [SAMPLE_DISH],
            totalDishes: 1,
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/restaurants")) {
        return new Response(
          JSON.stringify({
            restaurants: [{ ...SAMPLE_RESTAURANT, dishCount: 25 }],
            pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
            filters: { cities: ["Bengaluru"], cuisines: ["South Indian"] },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <RestaurantExplorer />
        <RestaurantMenuView restaurantId="R001" />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Chaat Hub 1").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("Mysore Masala Dosa")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Add to Cart/i }));
    await waitFor(() => {
      expect(screen.getByLabelText("Increase Mysore Masala Dosa")).toBeTruthy();
    });

    fireEvent.click(screen.getByLabelText("Increase Mysore Masala Dosa"));
    await waitFor(() => {
      expect(screen.getByText("2")).toBeTruthy();
    });
  });

  it("handles AI chat prompts, dietary filters, new conversation, and API errors", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.startsWith("/api/cart")) {
        return new Response(JSON.stringify({ cart: makeEmptyCart() }), { status: 200 });
      }
      if (url.startsWith("/api/conversations") && method === "GET") {
        return new Response(JSON.stringify({ conversations: [] }), { status: 200 });
      }
      if (url === "/api/conversations" && method === "POST") {
        return new Response(
          JSON.stringify({
            conversation: {
              id: "conv_1",
              sessionId: "web_test_1",
              title: "New Conversation",
              dietPreference: null,
              budgetPreference: null,
              allergenPreferences: [],
              messageCount: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 201 }
        );
      }
      if (url === "/api/agent/chat") {
        const body = JSON.parse(String(init?.body)) as {
          message: string;
          profile?: { diet?: string; maxBudget?: number };
        };
        if (body.message.includes("error")) {
          return new Response(
            JSON.stringify({
              sessionId: "web_test_1",
              assistantMessage: "GEMINI_API_KEY is not configured.",
              detectedIntent: "configuration_required",
              recommendations: [],
              requestedAction: null,
              actionResult: null,
              requiresConfirmation: false,
              error: {
                code: "MISSING_GEMINI_API_KEY",
                message: "GEMINI_API_KEY is not configured.",
              },
            }),
            { status: 503 }
          );
        }
        return new Response(
          JSON.stringify({
            sessionId: "web_test_1",
            assistantMessage: `Found Mysore Masala Dosa for ₹135 (diet=${body.profile?.diet ?? "any"}).`,
            detectedIntent: "find_food",
            recommendations: [
              {
                rank: 1,
                matchScore: 98,
                reason: "Spicy vegetarian pick.",
                matchedFactors: ["Vegetarian"],
                estimatedTotalForParty: null,
                restaurant: SAMPLE_RESTAURANT,
                dish: SAMPLE_DISH,
              },
            ],
            requestedAction: "recommend_dishes",
            actionResult: { toolName: "recommend_dishes", status: "ok" },
            requiresConfirmation: false,
            error: null,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <AgentChat />
      </CartProvider>
    );

    fireEvent.change(screen.getByLabelText("Diet:"), {
      target: { value: "veg" },
    });
    fireEvent.change(screen.getByLabelText("Max ₹:"), {
      target: { value: "200" },
    });

    const input = screen.getByLabelText("Message Twiggy Genie") as HTMLInputElement;
    await waitFor(() => {
      expect(input.disabled).toBe(false);
    });
    fireEvent.change(input, { target: { value: "Spicy dosa please" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByText(/Found Mysore Masala Dosa for ₹135 \(diet=veg\)/)).toBeTruthy();
      expect(screen.getByText(/#1 Mysore Masala Dosa/)).toBeTruthy();
    });

    // API error message is rendered gracefully
    fireEvent.change(input, { target: { value: "trigger error" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "GEMINI_API_KEY is not configured."
      );
    });

    // New Conversation clears message history
    fireEvent.click(screen.getByRole("button", { name: "New Conversation" }));
    await waitFor(() => {
      expect(screen.queryByText(/#1 Mysore Masala Dosa/)).toBeNull();
    });
  });

  it("supports cart checkout confirmation, order tracking timeline, and responsive navbar/drawer", async () => {
    const orderRecord = {
      id: "ORD-20261224-ABC123",
      sessionId: "web_test_1",
      idempotencyKey: "idem_1",
      status: "confirmed" as const,
      customerName: "Aarav",
      deliveryAddress: "Indiranagar",
      notes: null,
      subtotal: 270,
      deliveryFee: 0,
      total: 270,
      currency: "INR" as const,
      estimatedEtaMinutes: 25,
      createdAt: new Date("2026-12-24T07:00:00Z").toISOString(),
      updatedAt: new Date("2026-12-24T07:00:00Z").toISOString(),
      items: [
        {
          id: "oi_1",
          dishId: "D0001",
          restaurantId: "R001",
          dishName: "Mysore Masala Dosa",
          restaurantName: "Chaat Hub 1",
          unitPrice: 135,
          quantity: 2,
          lineTotal: 270,
          prepMinutes: 10,
        },
      ],
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.startsWith("/api/cart") && method === "GET") {
        return new Response(JSON.stringify({ cart: makePopulatedCart(2) }), { status: 200 });
      }
      if (url === "/api/orders" && method === "POST") {
        return new Response(JSON.stringify({ order: orderRecord }), { status: 201 });
      }
      if (url.startsWith("/api/orders/ORD-20261224-ABC123")) {
        return new Response(JSON.stringify({ order: orderRecord }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <Navbar />
        <CartDrawer />
        <CartPanel />
        <OrderTracker orderId="ORD-20261224-ABC123" />
      </CartProvider>
    );

    // Responsive mobile menu toggle
    fireEvent.click(screen.getByLabelText("Toggle mobile menu"));
    expect(screen.getByLabelText("Mobile navigation")).toBeTruthy();

    // Open cart drawer via Navbar cart button
    fireEvent.click(screen.getByLabelText("Open cart"));
    expect(screen.getByRole("dialog", { name: /Shopping cart drawer/i })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Close cart drawer"));

    // Place order from CartPanel
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Place Order · ₹270/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Place Order · ₹270/i }));

    await waitFor(() => {
      expect(screen.getAllByText("ORD-20261224-ABC123").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Order Status Timeline/i)).toBeTruthy();
      expect(screen.getByText(/no real payment was charged/i)).toBeTruthy();
    });
  });

  it("toggles the floating AI Genie quick-chat panel and maps cuisine food photography", async () => {
    expect(resolveFoodMedia("Hyderabadi Veg Biryani").imageUrl).toContain(
      "/images/catalog/"
    );
    expect(resolveFoodMedia("Gulab Jamun", "Desserts").imageUrl).toContain(
      "/images/catalog/"
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/cart")) {
        return new Response(JSON.stringify({ cart: makeEmptyCart() }), { status: 200 });
      }
      if (url === "/api/agent/chat") {
        return new Response(
          JSON.stringify({
            sessionId: "web_test_1",
            assistantMessage: "Top match: Mysore Masala Dosa for ₹135.",
            detectedIntent: "find_food",
            recommendations: [
              {
                rank: 1,
                matchScore: 96,
                reason: "Crispy South Indian pick.",
                matchedFactors: ["Veg"],
                estimatedTotalForParty: null,
                restaurant: SAMPLE_RESTAURANT,
                dish: SAMPLE_DISH,
              },
            ],
            requestedAction: "recommend_dishes",
            actionResult: { toolName: "recommend_dishes", status: "ok" },
            requiresConfirmation: false,
            error: null,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <FloatingGenieWidget />
      </CartProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open AI Genie assistant" }));
    expect(
      screen.getByRole("dialog", { name: "Quick Twiggy Genie chat panel" })
    ).toBeTruthy();

    const quickInput = screen.getByLabelText(
      "Quick message to Twiggy Genie"
    ) as HTMLInputElement;
    await waitFor(() => {
      expect(quickInput.disabled).toBe(false);
    });
    fireEvent.change(quickInput, { target: { value: "Masala dosa" } });
    fireEvent.submit(quickInput.closest("form")!);

    await waitFor(() => {
      expect(screen.getByText(/Top match: Mysore Masala Dosa/)).toBeTruthy();
    });
  });
});
