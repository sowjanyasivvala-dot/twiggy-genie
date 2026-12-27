// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dishesJson from "../../data/dishes.json";
import restaurantsJson from "../../data/restaurants.json";
import RestaurantDetailPage from "@/app/restaurants/[id]/page";
import { CartPanel } from "@/components/commerce/CartPanel";
import { CartProvider } from "@/components/commerce/CartProvider";
import { CartToast } from "@/components/commerce/CartToast";
import { RestaurantExplorer } from "@/components/commerce/RestaurantExplorer";
import { RestaurantMenuView } from "@/components/commerce/RestaurantMenuView";
import { formatUserSessionId } from "@/lib/auth/session-shared";
import {
  CITY_HERO_IMAGES,
  FALLBACK_FOOD_IMAGE,
  resolveFoodMedia,
  resolveRestaurantMedia,
} from "@/lib/food-media";
import type { AuthenticatedUser } from "@/lib/supabase/server";
import { addToCart, type CartPrismaClient } from "@/services/cart-service";
import {
  handleAddToCart,
  handleCreateOrder,
  handleDeleteCart,
  handleGetCart,
  handleGetRestaurantMenu,
  handleUpdateCart,
} from "@/services/commerce-handlers";
import { createOfficialCatalogPrisma } from "../../evaluations/run-official-intents";

const pushMock = vi.fn();
const replaceMock = vi.fn();

const mockAuthState = {
  user: null as AuthenticatedUser | null,
  profile: null,
  loadingAuth: false,
  authConfigured: true,
  sessionExpiredNotice: null,
  refreshProfile: vi.fn(async () => null),
  setProfile: vi.fn(),
  signOut: vi.fn(async () => {}),
  clearSessionExpiredNotice: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => "/restaurants",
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

vi.mock("@/components/auth/AuthProvider", () => ({
  useOptionalAuth: () => mockAuthState,
  useAuth: () => mockAuthState,
}));

const AUTH_USER: AuthenticatedUser = {
  id: "user_phase18_1",
  email: "phase18@example.com",
  fullName: "Phase18 Diner",
  emailConfirmed: true,
};

function createStatefulOfficialCartPrisma() {
  const base = createOfficialCatalogPrisma();
  const restaurants = new Map(restaurantsJson.map((r) => [r.id, r]));
  const dishes = new Map(
    dishesJson.map((d) => [d.id, { ...d, restaurant: restaurants.get(d.restaurant_id)! }])
  );
  const carts = new Map<string, { id: string; session_id: string; user_id: string | null }>();
  const cartItems = new Map<
    string,
    { id: string; cart_id: string; dish_id: string; quantity: number }
  >();
  let seq = 1;

  const prisma = {
    dish: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        dishes.get(where.id) ?? null,
    },
    restaurant: base.restaurant,
    cart: {
      findUnique: async ({ where }: { where: { session_id: string } }) => {
        const cart = carts.get(where.session_id);
        if (!cart) return null;
        const items = Array.from(cartItems.values())
          .filter((ci) => ci.cart_id === cart.id)
          .map((ci) => ({ ...ci, dish: dishes.get(ci.dish_id)! }));
        return { ...cart, items };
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
        return row ? { ...row, dish: dishes.get(row.dish_id)! } : null;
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
      update: async ({
        where,
        data,
      }: {
        where: { cart_id_dish_id: { cart_id: string; dish_id: string } };
        data: { quantity: number };
      }) => {
        const key = `${where.cart_id_dish_id.cart_id}:${where.cart_id_dish_id.dish_id}`;
        const existing = cartItems.get(key);
        if (!existing) throw new Error("Not found");
        existing.quantity = data.quantity;
        return existing;
      },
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
    getCartItemCount: () => cartItems.size,
  };

  return prisma;
}

beforeEach(() => {
  window.localStorage.clear();
  pushMock.mockReset();
  replaceMock.mockReset();
  mockAuthState.user = null;
  mockAuthState.loadingAuth = false;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Phase 18: Restaurant & Dish Imagery across all 6 cities", () => {
  it("resolves existing image files on disk and serves distinct images per city, restaurant, and menu dish", () => {
    const publicDir = path.resolve(process.cwd(), "public");
    expect(
      fs.existsSync(path.join(publicDir, FALLBACK_FOOD_IMAGE.replace(/^\//, "")))
    ).toBe(true);

    // Every city has a distinct hero image file on disk
    const cities = [
      "Hyderabad",
      "Bengaluru",
      "Mumbai",
      "Pune",
      "Chennai",
      "Delhi",
    ];
    const cityUrls = new Set(
      cities.map((c) => CITY_HERO_IMAGES[c.toLowerCase()])
    );
    expect(cityUrls.size).toBe(6);
    for (const url of cityUrls) {
      expect(fs.existsSync(path.join(publicDir, url.replace(/^\//, "")))).toBe(
        true
      );
    }

    // All 120 restaurants resolve valid local images and vary across restaurants & cities
    const restaurantUrls = new Set<string>();
    for (const rest of restaurantsJson) {
      const media = resolveRestaurantMedia({
        restaurantId: rest.id,
        cuisine: rest.cuisine,
        city: rest.city,
      });
      expect(
        fs.existsSync(path.join(publicDir, media.imageUrl.replace(/^\//, "")))
      ).toBe(true);
      expect(media.fallbackUrl).toBe(FALLBACK_FOOD_IMAGE);
      restaurantUrls.add(media.imageUrl);
    }
    expect(restaurantUrls.size).toBeGreaterThanOrEqual(20);

    // All 3,000 dishes resolve valid existing images and show visual variety within a menu
    const r001MenuDishes = dishesJson.filter((d) => d.restaurant_id === "R001");
    const r001MediaSet = new Set(
      r001MenuDishes.map(
        (d) =>
          resolveFoodMedia(d.name, "South Indian", { dishId: d.id }).imageUrl
      )
    );
    expect(r001MediaSet.size).toBeGreaterThanOrEqual(3);

    for (const dish of dishesJson) {
      const rest = restaurantsJson.find((r) => r.id === dish.restaurant_id)!;
      const media = resolveFoodMedia(dish.name, rest.cuisine, {
        dishId: dish.id,
      });
      expect(
        fs.existsSync(path.join(publicDir, media.imageUrl.replace(/^\//, "")))
      ).toBe(true);
    }
  });
});

describe("Phase 18: Auth-gated Menus & Cart/Order Flows (Frontend & Backend)", () => {
  it("keeps restaurant listing open for guests while redirecting View Menu clicks to /login?next=/restaurants/<id>", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/restaurants")) {
          return new Response(
            JSON.stringify({
              restaurants: restaurantsJson
                .slice(0, 3)
                .map((r) => ({ ...r, dishCount: 25 })),
              pagination: { page: 1, limit: 12, total: 3, totalPages: 1 },
              filters: {
                cities: ["Bengaluru", "Mumbai", "Hyderabad"],
                cuisines: ["South Indian", "North Indian", "Biryani"],
              },
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    const { unmount } = render(
      <CartProvider>
        <RestaurantExplorer />
      </CartProvider>
    );

    const viewMenuLinks = await screen.findAllByRole("link", {
      name: /View Menu/i,
    });
    expect(viewMenuLinks.length).toBe(3);
    expect(viewMenuLinks[0].getAttribute("href")).toBe(
      "/login?next=%2Frestaurants%2FR001"
    );
    unmount();

    // Direct navigation to /restaurants/R001 when unauthenticated triggers login redirect & blocks menu display
    render(
      <CartProvider>
        <RestaurantDetailPage />
      </CartProvider>
    );
    expect(
      screen.getByText(/Sign in to view this restaurant's menu/i)
    ).toBeTruthy();
    expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Frestaurants%2FR001");
  });

  it("blocks unauthenticated API calls to menu, cart, and orders with 401 AUTH_REQUIRED", async () => {
    const prisma = createStatefulOfficialCartPrisma();

    const menuGuest = await handleGetRestaurantMenu(
      new Request("http://localhost/api/restaurants/R001/menu"),
      "R001",
      prisma as never,
      async () => null
    );
    expect(menuGuest.status).toBe(401);

    const cartGetGuest = await handleGetCart(
      new Request("http://localhost/api/cart"),
      prisma as never,
      async () => null
    );
    expect(cartGetGuest.status).toBe(401);

    const cartAddGuest = await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: "D0001", quantity: 1 }),
      }),
      prisma as never,
      async () => null
    );
    expect(cartAddGuest.status).toBe(401);

    const orderGuest = await handleCreateOrder(
      new Request("http://localhost/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      prisma as never,
      async () => null
    );
    expect(orderGuest.status).toBe(401);
  });

  it("validates all 3,000 official dishes for valid IDs, positive prices, no duplicate cart items, and restaurant switching", async () => {
    const prisma = createStatefulOfficialCartPrisma();
    const typedPrisma = prisma as unknown as CartPrismaClient;
    const openRestaurants = new Set(
      restaurantsJson.filter((r) => r.is_open).map((r) => r.id)
    );

    // Every dish across all 120 restaurants has valid ID & positive integer price
    expect(dishesJson).toHaveLength(3000);
    for (const d of dishesJson) {
      expect(d.id).toMatch(/^D\d{4}$/);
      expect(Number.isInteger(d.price)).toBe(true);
      expect(d.price).toBeGreaterThan(0);
    }

    // Add multiple different dishes from an open restaurant (R001) and add duplicate dish IDs -> single CartItem per dish
    const r001Dishes = dishesJson.filter((d) => d.restaurant_id === "R001");
    expect(openRestaurants.has("R001")).toBe(true);

    const session = formatUserSessionId(AUTH_USER.id);
    await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: r001Dishes[0].id, quantity: 1 }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    // Add same dish again -> quantity increments without duplicate row
    await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: r001Dishes[0].id, quantity: 2 }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    // Add second distinct dish from same restaurant
    const multiAdd = await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: r001Dishes[1].id, quantity: 1 }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    const multiBody = await multiAdd.json();
    expect(multiAdd.status).toBe(200);
    expect(multiBody.cart.uniqueItemCount).toBe(2);
    expect(multiBody.cart.itemCount).toBe(4);
    expect(prisma.getCartItemCount()).toBe(2);
    expect(multiBody.cart.total).toBe(
      r001Dishes[0].price * 3 + r001Dishes[1].price * 1
    );

    // Quantity increase, decrease, removal
    const incRes = await handleUpdateCart(
      new Request("http://localhost/api/cart", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: r001Dishes[1].id, quantity: 3 }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    const incBody = await incRes.json();
    expect(incBody.cart.itemCount).toBe(6);

    const delRes = await handleDeleteCart(
      new Request(
        `http://localhost/api/cart?dishId=${encodeURIComponent(r001Dishes[0].id)}`,
        { method: "DELETE" }
      ),
      typedPrisma,
      async () => AUTH_USER
    );
    const delBody = await delRes.json();
    expect(delBody.cart.uniqueItemCount).toBe(1);

    // Switching restaurant with replaceCart=false returns 409; replaceCart=true switches cleanly
    const r002Open = restaurantsJson.find((r) => r.id !== "R001" && r.is_open)!;
    const r002Dish = dishesJson.find((d) => d.restaurant_id === r002Open.id)!;

    const conflictRes = await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId: r002Dish.id, quantity: 1 }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    expect(conflictRes.status).toBe(409);

    const replacedRes = await handleAddToCart(
      new Request("http://localhost/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId: r002Dish.id,
          quantity: 1,
          replaceCart: true,
        }),
      }),
      typedPrisma,
      async () => AUTH_USER
    );
    const replacedBody = await replacedRes.json();
    expect(replacedRes.status).toBe(200);
    expect(replacedBody.cart.items).toHaveLength(1);
    expect(replacedBody.cart.items[0].dishId).toBe(r002Dish.id);

    // Verify open-restaurant spot-check across every restaurant via addToCart service
    for (const rest of restaurantsJson) {
      const sampleDish = dishesJson.find((d) => d.restaurant_id === rest.id)!;
      if (rest.is_open) {
        const res = await addToCart(
          typedPrisma,
          session,
          { dishId: sampleDish.id, quantity: 1, replaceCart: true },
          AUTH_USER.id
        );
        expect(res.items[0].dishId).toBe(sampleDish.id);
        expect(res.total).toBe(sampleDish.price);
      } else {
        await expect(
          addToCart(typedPrisma, session, {
            dishId: sampleDish.id,
            quantity: 1,
            replaceCart: true,
          })
        ).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });
      }
    }
  });

  it("shows clear toast feedback and conflict resolution when authenticated user adds/switches dishes in UI", async () => {
    mockAuthState.user = AUTH_USER;

    const r001 = restaurantsJson.find((r) => r.id === "R001")!;
    const r001Dishes = dishesJson.filter((d) => d.restaurant_id === "R001").slice(0, 2);
    let currentCart = {
      id: "cart_u1",
      sessionId: formatUserSessionId(AUTH_USER.id),
      items: [] as Array<unknown>,
      itemCount: 0,
      uniqueItemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
      currency: "INR",
      hasUnavailableItems: false,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        if (url.startsWith("/api/restaurants/R001/menu")) {
          return new Response(
            JSON.stringify({
              restaurant: r001,
              dishes: r001Dishes,
              totalDishes: r001Dishes.length,
            }),
            { status: 200 }
          );
        }
        if (url.startsWith("/api/cart") && method === "GET") {
          return new Response(JSON.stringify({ cart: currentCart }), {
            status: 200,
          });
        }
        if (url === "/api/cart" && method === "POST") {
          const body = JSON.parse(String(init?.body)) as {
            dishId: string;
            quantity: number;
            replaceCart?: boolean;
          };
          if (body.dishId === r001Dishes[1].id && !body.replaceCart) {
            return new Response(
              JSON.stringify({
                code: "MULTIPLE_RESTAURANTS_NOT_ALLOWED",
                error: "Cart currently has items from another restaurant.",
              }),
              { status: 409 }
            );
          }
          const targetDish = r001Dishes.find((d) => d.id === body.dishId)!;
          currentCart = {
            ...currentCart,
            items: [
              {
                id: `ci_${targetDish.id}`,
                dishId: targetDish.id,
                quantity: body.quantity,
                dish: targetDish,
                restaurant: r001,
                unitPrice: targetDish.price,
                lineTotal: targetDish.price * body.quantity,
              },
            ],
            itemCount: body.quantity,
            uniqueItemCount: 1,
            subtotal: targetDish.price * body.quantity,
            total: targetDish.price * body.quantity,
          };
          return new Response(JSON.stringify({ cart: currentCart }), {
            status: 200,
          });
        }
        return new Response("{}", { status: 404 });
      })
    );

    render(
      <CartProvider>
        <RestaurantMenuView restaurantId="R001" />
        <CartPanel />
        <CartToast />
      </CartProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(r001Dishes[0].name)).toBeTruthy();
      expect(screen.getByText(r001Dishes[1].name)).toBeTruthy();
    });

    const addButtons = screen.getAllByRole("button", { name: /Add to Cart/i });
    fireEvent.click(addButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText(new RegExp(`Added 1 × ${r001Dishes[0].name}`, "i"))
      ).toBeTruthy();
    });

    // Trigger restaurant-switch conflict UI on second item and resolve cleanly
    fireEvent.click(addButtons[1]);
    await waitFor(() => {
      expect(screen.getByText(/Replace existing cart\?/i)).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Switch Restaurant & Add/i })
    );
    await waitFor(() => {
      expect(
        screen.getByText(new RegExp(`Added 1 × ${r001Dishes[1].name}`, "i"))
      ).toBeTruthy();
    });
  });
});
