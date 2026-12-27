import { describe, expect, it, vi } from "vitest";
import { handleAgentChat } from "@/agents/agent-handler";
import { ConversationMemoryStore } from "@/agents/conversation-memory";
import { GeminiTimeoutError, type GeminiModelClient } from "@/agents/gemini-client";
import { verifyOfficialDatasetCompliance } from "@/lib/dataset";
import { redactLogText } from "@/lib/logger";
import { executeDiscoveryMcpTool } from "@/mcp/tools/discovery-tools";
import { addToCart, type CartPrismaClient } from "@/services/cart-service";
import {
  handleListOrders,
  handleSearchDishes,
  handleTransitionOrderStatus,
} from "@/services/commerce-handlers";
import {
  createOrder,
  ORDER_STATUS_TRANSITIONS,
  type OrderPrismaClient,
  type OrderRecord,
} from "@/services/order-service";
import type { OrderStatus } from "@/types/commerce";
import { createOfficialCatalogPrisma } from "../../evaluations/run-official-intents";

describe("Phase 14 Backend & Database v2", () => {
  it("verifies strict compliance with the official twiggy_genie_v1 dataset", () => {
    const report = verifyOfficialDatasetCompliance();

    expect(report.compliant).toBe(true);
    expect(report.restaurantCount).toBe(120);
    expect(report.dishCount).toBe(3000);
    expect(report.intentCount).toBe(40);
    expect(report.minDishesPerRestaurant).toBe(25);
    expect(report.maxDishesPerRestaurant).toBe(25);
    expect(report.duplicateRestaurantIds).toBe(0);
    expect(report.duplicateDishIds).toBe(0);
    expect(report.orphanedDishes).toBe(0);
    expect(report.cities).toEqual([
      "Bengaluru",
      "Chennai",
      "Delhi",
      "Hyderabad",
      "Mumbai",
      "Pune",
    ]);
  });

  it("supports combined advanced dish search with filters, sorting, and pagination via GET /api/dishes", async () => {
    const prisma = createOfficialCatalogPrisma() as unknown as Parameters<
      typeof handleSearchDishes
    >[1];

    const res = await handleSearchDishes(
      new Request(
        "http://localhost/api/dishes?city=Bengaluru&vegType=veg&jainFriendly=true&maxBudget=250&minRating=3.5&sortBy=price_asc&page=1&limit=5"
      ),
      prisma
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.dishes.length).toBeGreaterThan(0);
    expect(body.dishes.length).toBeLessThanOrEqual(5);
    for (const d of body.dishes) {
      expect(d.veg_type).toBe("veg");
      expect(d.jain_friendly).toBe(true);
      expect(d.price).toBeLessThanOrEqual(250);
      expect(d.rating).toBeGreaterThanOrEqual(3.5);
      expect(d.restaurant.city).toBe("Bengaluru");
      expect(d.restaurant.is_open).toBe(true);
    }
    // Sorted ascending by price
    for (let i = 1; i < body.dishes.length; i += 1) {
      expect(body.dishes[i].price).toBeGreaterThanOrEqual(
        body.dishes[i - 1].price
      );
    }
  });

  it("enforces single-restaurant cart compatibility in addToCart", async () => {
    const officialPrisma =
      createOfficialCatalogPrisma() as unknown as CartPrismaClient;

    // R001 dish -> allowed
    const first = await addToCart(officialPrisma, "sess_compat_1", {
      dishId: "D0001",
      quantity: 1,
    });
    expect(first.itemCount).toBe(1);

    // Find an open restaurant dish not belonging to R001
    const rawDishes = await (
      officialPrisma as unknown as {
        dish: {
          findMany: (args: unknown) => Promise<
            Array<{
              id: string;
              restaurant_id: string;
              restaurant: { is_open: boolean };
            }>
          >;
        };
      }
    ).dish.findMany({});
    const otherOpenDish = rawDishes.find(
      (d) => d.restaurant_id !== "R001" && d.restaurant.is_open
    );
    expect(otherOpenDish).toBeDefined();

    await expect(
      addToCart(officialPrisma, "sess_compat_1", {
        dishId: otherOpenDish!.id,
        quantity: 1,
      })
    ).rejects.toMatchObject({
      code: "MULTIPLE_RESTAURANTS_NOT_ALLOWED",
      status: 409,
    });
  });

  it("records order status history, lists session order history, and validates state transitions & cancellation", async () => {
    const orders = new Map<string, OrderRecord>();
    const carts = new Map<string, { id: string; session_id: string }>([
      ["sess_hist_1", { id: "c1", session_id: "sess_hist_1" }],
    ]);
    let cartItems = [
      {
        id: "ci_1",
        dish_id: "D0001",
        quantity: 2,
        dish: {
          id: "D0001",
          name: "Mysore Masala Dosa",
          price: 343,
          prep_minutes: 10,
          restaurant: {
            id: "R001",
            name: "Chaat Hub 1",
            lat: 13.04,
            lng: 77.61,
            is_open: true,
          },
        },
      },
    ];

    const orderPrisma: OrderPrismaClient = {
      order: {
        findUnique: async ({ where }) => {
          if (where.id) return orders.get(where.id) ?? null;
          return null;
        },
        findMany: async ({ where }) =>
          Array.from(orders.values()).filter(
            (o) =>
              (!where?.session_id || o.session_id === where.session_id) &&
              (!where?.status || o.status === where.status)
          ),
        count: async ({ where }) =>
          Array.from(orders.values()).filter(
            (o) =>
              (!where?.session_id || o.session_id === where.session_id) &&
              (!where?.status || o.status === where.status)
          ).length,
        update: async ({ where, data }) => {
          const existing = orders.get(where.id)!;
          existing.status = data.status;
          existing.updated_at = new Date();
          if (data.status_history?.create) {
            existing.status_history = [
              ...(existing.status_history ?? []),
              ...data.status_history.create.map((h, i) => ({
                id: `osh_${Date.now()}_${i}`,
                order_id: existing.id,
                status: h.status,
                note: h.note,
                changed_at: new Date(),
              })),
            ];
          }
          return existing;
        },
      },
      $transaction: async (fn) =>
        fn({
          order: {
            findUnique: async ({ where }) =>
              where.id ? (orders.get(where.id) ?? null) : null,
            create: async ({ data }) => {
              const now = new Date();
              const rec: OrderRecord = {
                id: data.id,
                session_id: data.session_id,
                idempotency_key: data.idempotency_key,
                status: data.status,
                customer_name: data.customer_name,
                delivery_address: data.delivery_address,
                notes: data.notes,
                subtotal: data.subtotal,
                delivery_fee: data.delivery_fee,
                total: data.total,
                estimated_eta_minutes: data.estimated_eta_minutes,
                created_at: now,
                updated_at: now,
                items: data.items.create.map((it, idx) => ({
                  id: `oi_${idx}`,
                  ...it,
                })),
                status_history: (data.status_history?.create ?? []).map(
                  (h, idx) => ({
                    id: `osh_init_${idx}`,
                    order_id: data.id,
                    status: h.status,
                    note: h.note,
                    changed_at: now,
                  })
                ),
              };
              orders.set(rec.id, rec);
              return rec;
            },
          },
          cart: {
            findUnique: async ({ where }) => {
              const c = carts.get(where.session_id);
              return c ? { ...c, items: cartItems } : null;
            },
          },
          cartItem: {
            deleteMany: async () => {
              const count = cartItems.length;
              cartItems = [];
              return { count };
            },
          },
        }),
    };

    const authHistUser = async () => ({
      id: "user_hist_1",
      email: "hist@example.com",
      fullName: "Hist Tester",
      emailConfirmed: true,
    });

    const created = await createOrder(orderPrisma, "sess_hist_1", {
      customerName: "Aarav",
    });
    expect(created.status).toBe("confirmed");
    expect(created.statusHistory?.map((h) => h.status)).toEqual(["confirmed"]);

    // History listing returns created order
    const listRes = await handleListOrders(
      new Request("http://localhost/api/orders?sessionId=sess_hist_1"),
      orderPrisma,
      authHistUser
    );
    const listBody = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listBody.orders).toHaveLength(1);
    expect(listBody.orders[0].id).toBe(created.id);

    // Other session cannot cancel
    const forbiddenRes = await handleTransitionOrderStatus(
      new Request(`http://localhost/api/orders/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_other",
          status: "cancelled",
        }),
      }),
      created.id,
      orderPrisma,
      authHistUser
    );
    expect(forbiddenRes.status).toBe(403);

    // Owning session can transition confirmed -> preparing -> cancelled
    const prepRes = await handleTransitionOrderStatus(
      new Request(`http://localhost/api/orders/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_hist_1",
          status: "preparing",
          note: "Kitchen started",
        }),
      }),
      created.id,
      orderPrisma,
      authHistUser
    );
    expect(prepRes.status).toBe(200);

    const cancelRes = await handleTransitionOrderStatus(
      new Request(`http://localhost/api/orders/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_hist_1",
          status: "cancelled",
          note: "User cancelled before dispatch",
        }),
      }),
      created.id,
      orderPrisma,
      authHistUser
    );
    const cancelBody = await cancelRes.json();
    expect(cancelRes.status).toBe(200);
    expect(cancelBody.order.status).toBe("cancelled");
    expect(
      cancelBody.order.statusHistory.map((h: { status: OrderStatus }) => h.status)
    ).toEqual(["confirmed", "preparing", "cancelled"]);

    // Terminal state rejects subsequent transitions
    expect(ORDER_STATUS_TRANSITIONS.cancelled).toEqual([]);
    const invalidRes = await handleTransitionOrderStatus(
      new Request(`http://localhost/api/orders/${created.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_hist_1",
          status: "delivered",
        }),
      }),
      created.id,
      orderPrisma,
      authHistUser
    );
    expect(invalidRes.status).toBe(409);
  });

  it("supports deterministic AI Genie fallback when Gemini is unavailable or times out", async () => {
    const prisma = createOfficialCatalogPrisma();
    const memoryStore = new ConversationMemoryStore();

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const noKeyRes = await handleAgentChat(
        new Request("http://localhost/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: "sess_fallback_1",
            message: "Show me veg biryani under ₹250 in Hyderabad",
            fallbackOnUnavailable: true,
          }),
        }),
        { prisma, memoryStore }
      );
      const noKeyBody = await noKeyRes.json();
      expect(noKeyRes.status).toBe(200);
      expect(noKeyBody.detectedIntent).toContain("_fallback");
      expect(noKeyBody.recommendations.length).toBeGreaterThan(0);
      expect(noKeyBody.recommendations[0].dish.veg_type).toBe("veg");
      expect(noKeyBody.recommendations[0].dish.price).toBeLessThanOrEqual(250);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }

    // Timeout fallback
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const timeoutClient: GeminiModelClient = {
      model: "gemini-2.5-flash",
      generateContent: async () => {
        throw new GeminiTimeoutError(25000);
      },
    };
    const timeoutFallbackRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_fallback_2",
          message: "Show my cart",
          fallbackOnUnavailable: true,
        }),
      }),
      { prisma, geminiClient: timeoutClient, memoryStore }
    );
    const timeoutFallbackBody = await timeoutFallbackRes.json();
    expect(timeoutFallbackRes.status).toBe(200);
    expect(timeoutFallbackBody.requestedAction).toBe("get_cart");
    expect(timeoutFallbackBody.assistantMessage.toLowerCase()).toContain(
      "empty"
    );
    consoleSpy.mockRestore();
  });

  it("supports minRating and sortBy in MCP search_dishes and redacts credentials in logs", async () => {
    const prisma = createOfficialCatalogPrisma() as unknown as Parameters<
      typeof executeDiscoveryMcpTool
    >[2];
    const mcpRes = await executeDiscoveryMcpTool(
      "search_dishes",
      {
        city: "Bengaluru",
        vegType: "veg",
        minRating: 4.5,
        sortBy: "price_asc",
        limit: 4,
      },
      prisma
    );
    expect(mcpRes.isError).toBe(false);
    const parsed = JSON.parse(
      (mcpRes.content[0] as { text: string }).text
    ) as { dishes: Array<{ price: number; rating: number }> };
    expect(parsed.dishes.length).toBeGreaterThan(0);
    expect(parsed.dishes.every((d) => d.rating >= 4.5)).toBe(true);

    const scrubbed = redactLogText(
      "Failed connecting postgresql://admin:SuperSecret@db.example:5432/postgres with key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    expect(scrubbed).not.toContain("SuperSecret");
    expect(scrubbed).not.toContain("AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz");
    expect(scrubbed).toContain("***");
  });
});
