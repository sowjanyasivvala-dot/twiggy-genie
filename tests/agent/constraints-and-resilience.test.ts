import { describe, expect, it, vi } from "vitest";
import { handleAgentChat } from "@/agents/agent-handler";
import type { AgentPrismaClient } from "@/agents/agent-tools";
import { ConversationMemoryStore } from "@/agents/conversation-memory";
import {
  DEFAULT_GEMINI_MODEL,
  GeminiConfigError,
  GeminiTimeoutError,
  withGeminiResilience,
  type GeminiModelClient,
} from "@/agents/gemini-client";
import type { OrderRecord } from "@/services/order-service";
import { recommendFood } from "@/services/recommendation-engine";
import type { MenuDish, RestaurantRecord } from "@/types/commerce";

const FIXTURE_RESTAURANTS: RestaurantRecord[] = [
  {
    id: "R_HYD_SOUTH",
    name: "Deccan Tiffins",
    city: "Hyderabad",
    cuisine: "South Indian",
    description: "Traditional breakfast in Hyderabad.",
    lat: 17.385,
    lng: 78.486,
    rating: 4.6,
    open_hours: "07:00-22:00",
    is_open: true,
    price_band: 1,
  },
  {
    id: "R_HYD_DES",
    name: "Nizam Mithai House",
    city: "Hyderabad",
    cuisine: "Desserts",
    description: "Signature desserts in Hyderabad.",
    lat: 17.39,
    lng: 78.49,
    rating: 4.8,
    open_hours: "11:00-23:00",
    is_open: true,
    price_band: 2,
  },
  {
    id: "R_BLR_DES",
    name: "Garden City Sweets",
    city: "Bengaluru",
    cuisine: "Desserts",
    description: "Classic Indian and fusion desserts in Bengaluru.",
    lat: 12.9716,
    lng: 77.5946,
    rating: 4.7,
    open_hours: "10:00-23:00",
    is_open: true,
    price_band: 1,
  },
];

const FIXTURE_DISHES: MenuDish[] = [
  {
    id: "D_HYD_IDLI",
    restaurant_id: "R_HYD_SOUTH",
    name: "Idli Sambar",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: [],
    price: 120,
    prep_minutes: 10,
    rating: 4.7,
  },
  {
    id: "D_HYD_MEETHA",
    restaurant_id: "R_HYD_DES",
    name: "Double Ka Meetha",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 1,
    allergens: ["dairy"],
    price: 220,
    prep_minutes: 12,
    rating: 4.8,
  },
  {
    id: "D_BLR_JAMUN",
    restaurant_id: "R_BLR_DES",
    name: "Gulab Jamun",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: ["dairy"],
    price: 150,
    prep_minutes: 8,
    rating: 4.8,
  },
  {
    id: "D_BLR_SORBET",
    restaurant_id: "R_BLR_DES",
    name: "Vegan Mango Sorbet",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: [],
    price: 140,
    prep_minutes: 6,
    rating: 4.6,
  },
  {
    id: "D_BLR_BROWNIE",
    restaurant_id: "R_BLR_DES",
    name: "Nutty Chocolate Brownie",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 1,
    allergens: ["tree_nut"],
    price: 130,
    prep_minutes: 10,
    rating: 4.9,
  },
  {
    id: "D_BLR_CUSTARD",
    restaurant_id: "R_BLR_DES",
    name: "Caramel Egg Custard",
    veg_type: "egg",
    jain_friendly: false,
    spice_level: 1,
    allergens: ["egg"],
    price: 120,
    prep_minutes: 12,
    rating: 4.5,
  },
  {
    id: "D_BLR_KHEER_OVER",
    restaurant_id: "R_BLR_DES",
    name: "Saffron Kheer",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: ["dairy"],
    price: 151,
    prep_minutes: 12,
    rating: 4.9,
  },
];

function createIsolatedConstraintPrisma() {
  const carts = new Map<string, { id: string; session_id: string }>();
  const cartItems = new Map<
    string,
    { id: string; cart_id: string; dish_id: string; quantity: number }
  >();
  const orders = new Map<string, OrderRecord>();

  let cartSeq = 1;
  let cartItemSeq = 1;
  let orderItemSeq = 1;
  let addCartCalls = 0;
  let createOrderCalls = 0;

  function hydrateDish(dishId: string) {
    const dish = FIXTURE_DISHES.find((d) => d.id === dishId);
    if (!dish) return null;
    const restaurant = FIXTURE_RESTAURANTS.find(
      (r) => r.id === dish.restaurant_id
    );
    if (!restaurant) return null;
    return { ...dish, restaurant };
  }

  function hydrateCart(sessionId: string) {
    const cart = carts.get(sessionId);
    if (!cart) return null;
    const items = [];
    for (const row of cartItems.values()) {
      if (row.cart_id !== cart.id) continue;
      const dish = hydrateDish(row.dish_id);
      if (!dish) continue;
      items.push({ ...row, dish });
    }
    return { id: cart.id, session_id: cart.session_id, items };
  }

  const prisma = {
    dish: {
      findMany: async () => FIXTURE_DISHES.map((d) => hydrateDish(d.id)!),
      findUnique: async ({ where }: { where: { id: string } }) =>
        hydrateDish(where.id),
    },
    restaurant: {
      findMany: async (args: { select?: Record<string, unknown> }) => {
        if (args.select && !("name" in args.select)) {
          return FIXTURE_RESTAURANTS.map((r) => ({
            city: r.city,
            cuisine: r.cuisine,
          }));
        }
        return FIXTURE_RESTAURANTS.map((r) => ({
          ...r,
          _count: {
            dishes: FIXTURE_DISHES.filter((d) => d.restaurant_id === r.id).length,
          },
        }));
      },
      count: async () => FIXTURE_RESTAURANTS.length,
      findUnique: async ({ where }: { where: { id: string } }) =>
        FIXTURE_RESTAURANTS.find((r) => r.id === where.id) ?? null,
    },
    cart: {
      findUnique: async ({ where }: { where: { session_id: string } }) =>
        hydrateCart(where.session_id),
      upsert: async ({ where }: { where: { session_id: string } }) => {
        const existing = carts.get(where.session_id);
        if (existing) return existing;
        const created = {
          id: `cart_${cartSeq++}`,
          session_id: where.session_id,
        };
        carts.set(where.session_id, created);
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
        if (!row) return null;
        const dish = hydrateDish(row.dish_id);
        if (!dish) return null;
        return { ...row, dish };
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
        addCartCalls += 1;
        const key = `${where.cart_id_dish_id.cart_id}:${where.cart_id_dish_id.dish_id}`;
        const existing = cartItems.get(key);
        if (existing) {
          existing.quantity = update.quantity;
          return existing;
        }
        const created = {
          id: `ci_${cartItemSeq++}`,
          cart_id: create.cart_id,
          dish_id: create.dish_id,
          quantity: create.quantity,
        };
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
        addCartCalls += 1;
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
        for (const [key, row] of Array.from(cartItems.entries())) {
          if (row.cart_id !== where.cart_id) continue;
          if (where.dish_id && row.dish_id !== where.dish_id) continue;
          cartItems.delete(key);
          count += 1;
        }
        return { count };
      },
    },
    order: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; idempotency_key?: string };
      }) => {
        if (where.id) return orders.get(where.id) ?? null;
        if (where.idempotency_key) {
          for (const order of orders.values()) {
            if (order.idempotency_key === where.idempotency_key) return order;
          }
        }
        return null;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        order: {
          findUnique: prisma.order.findUnique,
          create: async ({
            data,
          }: {
            data: Omit<OrderRecord, "created_at" | "updated_at" | "items"> & {
              items: {
                create: Array<Omit<OrderRecord["items"][number], "id">>;
              };
            };
          }) => {
            createOrderCalls += 1;
            const now = new Date();
            const record: OrderRecord = {
              id: data.id,
              session_id: data.session_id,
              idempotency_key: data.idempotency_key ?? null,
              status: data.status,
              customer_name: data.customer_name ?? null,
              delivery_address: data.delivery_address ?? null,
              notes: data.notes ?? null,
              subtotal: data.subtotal,
              delivery_fee: data.delivery_fee,
              total: data.total,
              estimated_eta_minutes: data.estimated_eta_minutes,
              created_at: now,
              updated_at: now,
              items: data.items.create.map((item) => ({
                id: `oi_${orderItemSeq++}`,
                ...item,
              })),
            };
            orders.set(record.id, record);
            return record;
          },
        },
        cart: prisma.cart,
        cartItem: {
          deleteMany: async ({ where }: { where: { cart_id: string } }) =>
            prisma.cartItem.deleteMany({ where }),
        },
      };
      return fn(tx);
    },
  };

  return {
    prisma: prisma as unknown as AgentPrismaClient,
    orders,
    getMetrics: () => ({ addCartCalls, createOrderCalls }),
  };
}

describe("Task 1 & Task 3: Hard budget, category, diet, and allergen constraints", () => {
  it("1-3. returns structured empty results when no dishes match budget/category and rejects wrong-category or over-budget items", async () => {
    const { prisma } = createIsolatedConstraintPrisma();
    const memoryStore = new ConversationMemoryStore();

    // Direct engine check: Hyderabad has Idli (₹120, wrong category) and Double Ka Meetha (₹220, over budget).
    const direct = await recommendFood(prisma, {
      query: "a dessert under 150",
      page: 1,
      limit: 5,
      profile: { city: "Hyderabad", diet: "veg" },
    });
    expect(direct.status).toBe("no_results");
    expect(direct.recommendations).toEqual([]);
    expect(direct.noResultsGuidance?.message).toContain("couldn't find any available");
    expect(direct.noResultsGuidance?.message).toContain("₹150");
    expect(direct.noResultsGuidance?.message).toContain("Hyderabad");

    // Even if Gemini tries to drop budget/dessert OR runs a second relaxed recommend_dishes call, backend enforces constraints.
    const spyGenerate = vi
      .fn<GeminiModelClient["generateContent"]>()
      .mockResolvedValueOnce({
        functionCalls: [
          {
            id: "fc_relaxed_1",
            name: "recommend_dishes",
            // Model drops "dessert" and "under 150"
            args: { query: "vegetarian food in Hyderabad" },
          },
        ],
      })
      .mockResolvedValueOnce({
        functionCalls: [
          {
            id: "fc_relaxed_2",
            name: "recommend_dishes",
            // Model retries with relaxed category/budget in same turn
            args: { query: "south indian food in Hyderabad" },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "I couldn't find any available vegetarian desserts under ₹150 in Hyderabad. Would you like to increase your budget or explore another category?",
      });

    const res = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_no_budget_sub",
          message: "a dessert under 150",
          profile: { city: "Hyderabad", diet: "veg" },
        }),
      }),
      {
        prisma,
        geminiClient: { model: DEFAULT_GEMINI_MODEL, generateContent: spyGenerate },
        memoryStore,
      }
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.recommendations).toEqual([]);
    expect(body.assistantMessage).toContain("couldn't find any available");
    expect(body.assistantMessage).not.toContain("Idli");
    expect(body.assistantMessage).not.toContain("₹220");
    expect(body.assistantMessage).toContain("increase your budget");
  });

  it("4-5. enforces exact budget boundary (price === maxBudget) alongside vegetarian and allergen restrictions", async () => {
    const { prisma } = createIsolatedConstraintPrisma();

    // Budget = 150 in Bengaluru Desserts (veg, no allergens excluded):
    // Includes Gulab Jamun (₹150 exact boundary), Vegan Mango Sorbet (₹140), Nutty Brownie (₹130).
    // Excludes Caramel Egg Custard (egg, ₹120) and Saffron Kheer (₹151, over budget).
    const exactBoundary = await recommendFood(prisma, {
      query: "vegetarian desserts in Bengaluru under 150",
      page: 1,
      limit: 10,
      profile: { city: "Bengaluru", diet: "veg", maxBudget: 150 },
    });

    const names = exactBoundary.recommendations.map((r) => r.dish.name);
    expect(names).toContain("Gulab Jamun");
    expect(names).toContain("Vegan Mango Sorbet");
    expect(names).not.toContain("Saffron Kheer");
    expect(names).not.toContain("Caramel Egg Custard");

    // Exclude dairy AND tree_nut: only Vegan Mango Sorbet (₹140, veg, []) remains
    const strictAllergen = await recommendFood(prisma, {
      query: "vegetarian desserts in Bengaluru under 150",
      page: 1,
      limit: 10,
      profile: {
        city: "Bengaluru",
        diet: "veg",
        allergens: ["dairy", "tree_nut"],
        maxBudget: 150,
      },
    });
    expect(strictAllergen.recommendations).toHaveLength(1);
    expect(strictAllergen.recommendations[0].dish.name).toBe("Vegan Mango Sorbet");
  });

  it("6-7. preserves budget/diet/allergen constraints across turns and relaxes only upon explicit user approval", async () => {
    const { prisma } = createIsolatedConstraintPrisma();
    const memoryStore = new ConversationMemoryStore();
    let callIdx = 0;

    const gemini: GeminiModelClient = {
      model: DEFAULT_GEMINI_MODEL,
      generateContent: async () => {
        const i = callIdx++;
        if (i === 0) {
          return {
            functionCalls: [
              {
                id: "t1",
                name: "recommend_dishes",
                args: { query: "vegetarian dessert under 150 in Hyderabad" },
              },
            ],
          };
        }
        if (i === 1) {
          return {
            text: "I couldn't find any available vegetarian desserts under ₹150 in Hyderabad. Would you like to increase your budget or explore another category?",
          };
        }
        if (i === 2) {
          // Turn 2: model attempts relaxed query without repeating budget or diet
          return {
            functionCalls: [
              {
                id: "t2",
                name: "recommend_dishes",
                args: { query: "dessert in Hyderabad" },
              },
            ],
          };
        }
        if (i === 3) {
          return {
            text: "Still no available vegetarian desserts under ₹150 in Hyderabad.",
          };
        }
        if (i === 4) {
          // Turn 3: user explicitly approves budget change to 250
          return {
            functionCalls: [
              {
                id: "t3",
                name: "recommend_dishes",
                args: { query: "dessert in Hyderabad under 250" },
              },
            ],
          };
        }
        return {
          text: "With your updated ₹250 budget, Double Ka Meetha (₹220) is available in Hyderabad.",
        };
      },
    };

    // Turn 1: Lock Hyderabad + veg + dairy-free + dessert + maxBudget=150 -> 0 matches
    const res1 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_multi_constraints",
          message: "Find a vegetarian dessert under 150 in Hyderabad",
        }),
      }),
      { prisma, geminiClient: gemini, memoryStore }
    );
    const body1 = await res1.json();
    expect(body1.recommendations).toEqual([]);

    // Turn 2: Follow-up WITHOUT approving budget change ("check again") -> ₹150 & dessert STILL enforced!
    const res2 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_multi_constraints",
          message: "Any dessert options available?",
        }),
      }),
      { prisma, geminiClient: gemini, memoryStore }
    );
    const body2 = await res2.json();
    expect(body2.recommendations).toEqual([]);

    // Turn 3: Explicit user approval to increase budget -> ₹220 Double Ka Meetha is now returned!
    const res3 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_multi_constraints",
          message: "Yes, increase my budget to ₹250",
        }),
      }),
      { prisma, geminiClient: gemini, memoryStore }
    );
    const body3 = await res3.json();
    expect(body3.recommendations).toHaveLength(1);
    expect(body3.recommendations[0].dish.name).toBe("Double Ka Meetha");
    expect(body3.recommendations[0].dish.price).toBe(220);
  });
});

describe("Task 2 & Task 3: Gemini transient retries, error handling, and mutation safety", () => {
  it("8. retries transient HTTP 429/503/network errors with Retry-After and does not retry permanent 400/config errors", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    let transientAttempts = 0;
    const resilientOk = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          transientAttempts += 1;
          if (transientAttempts === 1) {
            const err = new Error("429 Too Many Requests") as Error & {
              status?: number;
              headers?: { get: (k: string) => string | null };
            };
            err.status = 429;
            err.headers = { get: (k) => (k === "retry-after" ? "0" : null) };
            throw err;
          }
          if (transientAttempts === 2) {
            const err = new Error("Service Unavailable") as Error & {
              status?: number;
            };
            err.status = 503;
            throw err;
          }
          if (transientAttempts === 3) {
            const err = new Error("socket hang up") as Error & {
              code?: string;
            };
            err.code = "ECONNRESET";
            throw err;
          }
          return { text: "Recovered after transient errors" };
        },
      },
      {
        maxRetries: 3,
        baseDelayMs: 1,
        maxDelayMs: 10,
        timeoutMs: 1000,
        retryDeadlineMs: 5000,
        randomFn: () => 0.5,
      }
    );

    const out = await resilientOk.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: "hi" }] }],
    });
    expect(out.text).toBe("Recovered after transient errors");
    expect(transientAttempts).toBe(4);

    // Permanent 400 error & GeminiConfigError must fail immediately without retry
    let permanentAttempts = 0;
    const permanentClient = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          permanentAttempts += 1;
          const err = new Error("Invalid API argument") as Error & {
            status?: number;
          };
          err.status = 400;
          throw err;
        },
      },
      { maxRetries: 3, baseDelayMs: 1 }
    );
    await expect(
      permanentClient.generateContent({
        model: DEFAULT_GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: "x" }] }],
      })
    ).rejects.toThrow("Invalid API argument");
    expect(permanentAttempts).toBe(1);

    let configAttempts = 0;
    const configClient = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          configAttempts += 1;
          throw new GeminiConfigError("GEMINI_NOT_CONFIGURED", "Missing GEMINI_API_KEY");
        },
      },
      { maxRetries: 3, baseDelayMs: 1 }
    );
    await expect(
      configClient.generateContent({
        model: DEFAULT_GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: "x" }] }],
      })
    ).rejects.toThrow("Missing GEMINI_API_KEY");
    expect(configAttempts).toBe(1);

    warnSpy.mockRestore();
  });

  it("9. returns clear failure message and sanitized logs after all retries are exhausted", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { prisma } = createIsolatedConstraintPrisma();

    let attempts = 0;
    const exhaustedClient = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          attempts += 1;
          const err = new Error(
            "503 Upstream timeout with key AIzaSySecretKey999999999999999"
          ) as Error & { status?: number };
          err.status = 503;
          throw err;
        },
      },
      {
        maxRetries: 2,
        baseDelayMs: 1,
        maxDelayMs: 5,
        timeoutMs: 1000,
        retryDeadlineMs: 2000,
      }
    );

    const res = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_exhausted",
          message: "Find desserts in Bengaluru",
        }),
      }),
      {
        prisma,
        geminiClient: exhaustedClient,
        memoryStore: new ConversationMemoryStore(),
      }
    );
    const body = await res.json();

    expect(attempts).toBe(3);
    expect(res.status).toBe(502);
    expect(body.error.code).toBe("GEMINI_API_ERROR");
    expect(body.error.message).toContain("multiple retries");
    expect(JSON.stringify(body)).not.toContain("AIzaSySecretKey");

    const logged = errSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain("AIzaSySecretKey999999999999999");

    // Also test timeout exhaustion produces 504 GEMINI_TIMEOUT cleanly
    const timedOut = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          throw new GeminiTimeoutError(500);
        },
      },
      { maxRetries: 1, baseDelayMs: 1, retryDeadlineMs: 500 }
    );
    const timeoutRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_timeout",
          message: "Find desserts in Bengaluru",
        }),
      }),
      {
        prisma,
        geminiClient: timedOut,
        memoryStore: new ConversationMemoryStore(),
      }
    );
    const timeoutBody = await timeoutRes.json();
    expect(timeoutRes.status).toBe(504);
    expect(timeoutBody.error.code).toBe("GEMINI_TIMEOUT");

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it("10. guarantees no duplicate cart additions or order creations across transient retries and fallback", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { prisma, orders, getMetrics } = createIsolatedConstraintPrisma();
    const memoryStore = new ConversationMemoryStore();

    // Scenario A: Iteration 0 executes add_to_cart(quantity=2), iteration 1 fails 503 once then succeeds
    let step = 0;
    const resilientCartClient = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          step += 1;
          if (step === 1) {
            return {
              functionCalls: [
                {
                  id: "c_add",
                  name: "add_to_cart",
                  args: { dishId: "D_BLR_SORBET", quantity: 2 },
                },
              ],
            };
          }
          if (step === 2) {
            const err = new Error("503 transient post-tool") as Error & {
              status?: number;
            };
            err.status = 503;
            throw err;
          }
          return {
            text: "Added 2 Vegan Mango Sorbet (₹280 total) to your cart.",
          };
        },
      },
      { maxRetries: 2, baseDelayMs: 1, retryDeadlineMs: 2000 }
    );

    const addRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_no_dup",
          message: "Add 2 Vegan Mango Sorbet to my cart",
        }),
      }),
      { prisma, geminiClient: resilientCartClient, memoryStore }
    );
    const addBody = await addRes.json();
    expect(addRes.status).toBe(200);
    expect(addBody.actionResult.cart.itemCount).toBe(2);
    expect(addBody.actionResult.cart.total).toBe(280);
    expect(getMetrics().addCartCalls).toBe(1);

    // Scenario B: Duplicate place_order calls inside the same confirmed turn create only ONE order
    const session = memoryStore.getOrCreate("sess_no_dup");
    session.pendingOrderConfirmation = true;

    const dupOrderClient: GeminiModelClient = {
      model: DEFAULT_GEMINI_MODEL,
      generateContent: vi
        .fn()
        .mockResolvedValueOnce({
          functionCalls: [
            { id: "o1", name: "place_order", args: { confirmed: true } },
            { id: "o2", name: "place_order", args: { confirmed: true } },
          ],
        })
        .mockResolvedValueOnce({
          text: "Your order has been confirmed.",
        }),
    };

    const orderRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_no_dup",
          message: "Yes, confirm my order",
        }),
      }),
      { prisma, geminiClient: dupOrderClient, memoryStore }
    );
    const orderBody = await orderRes.json();
    expect(orderRes.status).toBe(200);
    expect(orderBody.actionResult.status).toBe("ok");
    expect(orders.size).toBe(1);
    expect(getMetrics().createOrderCalls).toBe(1);

    // Scenario C: Post-tool failure with fallbackOnUnavailable=true does not replay add_to_cart
    let fallbackStep = 0;
    const postToolFailClient = withGeminiResilience(
      {
        model: DEFAULT_GEMINI_MODEL,
        generateContent: async () => {
          fallbackStep += 1;
          if (fallbackStep === 1) {
            return {
              functionCalls: [
                {
                  id: "c_add2",
                  name: "add_to_cart",
                  args: { dishId: "D_BLR_JAMUN", quantity: 1 },
                },
              ],
            };
          }
          const err = new Error("503 down permanently") as Error & {
            status?: number;
          };
          err.status = 503;
          throw err;
        },
      },
      { maxRetries: 1, baseDelayMs: 1, retryDeadlineMs: 2000 }
    );

    const fbRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_no_dup_fb",
          message: "Add 1 Gulab Jamun to cart",
          fallbackOnUnavailable: true,
        }),
      }),
      { prisma, geminiClient: postToolFailClient, memoryStore }
    );
    const fbBody = await fbRes.json();
    expect(fbRes.status).toBe(200);
    expect(fbBody.actionResult.cart.itemCount).toBe(1);
    expect(getMetrics().addCartCalls).toBe(2); // 1 from Scenario A + 1 from Scenario C (never replayed!)

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });
});
