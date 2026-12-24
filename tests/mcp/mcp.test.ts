import { describe, expect, it, vi } from "vitest";
import type { AgentPrismaClient } from "@/agents/agent-tools";
import { ConversationMemoryStore } from "@/agents/conversation-memory";
import { createTwiggyMcpClient } from "@/mcp/client";
import { createTwiggyMcpServer } from "@/mcp/server";
import { AGENT_TOOL_NAMES } from "@/schemas/agent";
import type { OrderRecord } from "@/services/order-service";
import type { MenuDish, RestaurantRecord } from "@/types/commerce";

const SAMPLE_RESTAURANTS: RestaurantRecord[] = [
  {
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
  },
  {
    id: "R099",
    name: "Closed Kitchen 99",
    city: "Mumbai",
    cuisine: "North Indian",
    description: "Currently closed restaurant.",
    lat: 19.076,
    lng: 72.8777,
    rating: 4.1,
    open_hours: "18:00-02:00",
    is_open: false,
    price_band: 2,
  },
];

const SAMPLE_DISHES: MenuDish[] = [
  {
    id: "D0001",
    restaurant_id: "R001",
    name: "Mysore Masala Dosa",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 4,
    allergens: [],
    price: 343,
    prep_minutes: 10,
    rating: 4.6,
  },
  {
    id: "D0002",
    restaurant_id: "R001",
    name: "Idli Sambar",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: [],
    price: 110,
    prep_minutes: 8,
    rating: 4.5,
  },
  {
    id: "D0991",
    restaurant_id: "R099",
    name: "Paneer Tikka",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 3,
    allergens: ["dairy"],
    price: 250,
    prep_minutes: 15,
    rating: 4.3,
  },
];

function createMockMcpPrisma() {
  const carts = new Map<string, { id: string; session_id: string }>();
  const cartItems = new Map<
    string,
    { id: string; cart_id: string; dish_id: string; quantity: number }
  >();
  const orders = new Map<string, OrderRecord>();

  let cartSeq = 1;
  let itemSeq = 1;
  let orderItemSeq = 1;

  function hydrateDish(dishId: string) {
    const dish = SAMPLE_DISHES.find((d) => d.id === dishId);
    if (!dish) return null;
    const restaurant = SAMPLE_RESTAURANTS.find(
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
      findMany: async () =>
        SAMPLE_DISHES.map((d) => hydrateDish(d.id)!).filter(
          (d) => d.restaurant.is_open
        ),
      findUnique: async ({ where }: { where: { id: string } }) =>
        hydrateDish(where.id),
    },
    restaurant: {
      findMany: async (args: { select?: Record<string, unknown> }) => {
        if (args.select && !("name" in args.select)) {
          return SAMPLE_RESTAURANTS.map((r) => ({
            city: r.city,
            cuisine: r.cuisine,
          }));
        }
        return SAMPLE_RESTAURANTS.map((r) => ({
          ...r,
          _count: {
            dishes: SAMPLE_DISHES.filter((d) => d.restaurant_id === r.id).length,
          },
        }));
      },
      count: async () => SAMPLE_RESTAURANTS.length,
      findUnique: async ({ where }: { where: { id: string } }) =>
        SAMPLE_RESTAURANTS.find((r) => r.id === where.id) ?? null,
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
        const key = `${where.cart_id_dish_id.cart_id}:${where.cart_id_dish_id.dish_id}`;
        const existing = cartItems.get(key);
        if (existing) {
          existing.quantity = update.quantity;
          return existing;
        }
        const created = {
          id: `ci_${itemSeq++}`,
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
    $transaction: async <T>(
      fn: (tx: unknown) => Promise<T>
    ): Promise<T> => {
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
            if (data.idempotency_key) {
              for (const existing of orders.values()) {
                if (existing.idempotency_key === data.idempotency_key) {
                  const err = new Error("Unique constraint failed") as Error & {
                    code: string;
                  };
                  err.code = "P2002";
                  throw err;
                }
              }
            }
            const now = new Date();
            const record: OrderRecord = {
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
        cartItem: prisma.cartItem,
      };
      return fn(tx);
    },
  };

  return {
    prisma: prisma as unknown as AgentPrismaClient,
    orders,
  };
}

describe("MCP tool discovery and schema validation", () => {
  it("registers and discovers all 9 commerce tools with JSON schemas", async () => {
    const { prisma } = createMockMcpPrisma();
    const client = await createTwiggyMcpClient({
      sessionId: "mcp_discover_1",
      prisma,
      memoryStore: new ConversationMemoryStore(),
    });

    try {
      const tools = await client.listTools();
      const names = tools.map((t) => t.name);

      for (const expectedName of AGENT_TOOL_NAMES) {
        expect(names).toContain(expectedName);
      }
      expect(tools).toHaveLength(AGENT_TOOL_NAMES.length);
      for (const tool of tools) {
        expect(tool.description).toBeTruthy();
        expect(tool.inputSchema).toBeTruthy();
      }
    } finally {
      await client.close();
    }
  });

  it("rejects invalid arguments, unknown tools, and shared default sessions", async () => {
    const { prisma } = createMockMcpPrisma();
    expect(() =>
      createTwiggyMcpServer({
        sessionId: "default",
        prisma,
        memoryStore: new ConversationMemoryStore(),
      })
    ).toThrowError(/cannot use 'default'/i);

    const client = await createTwiggyMcpClient({
      sessionId: "mcp_validation_1",
      prisma,
      memoryStore: new ConversationMemoryStore(),
    });

    try {
      const badQty = await client.callTool("add_to_cart", {
        dishId: "D0001",
        quantity: -3,
      });
      expect(badQty.actionResult.status).toBe("error");

      const extraField = await client.callTool("add_to_cart", {
        dishId: "D0001",
        quantity: 1,
        price: 1, // rejected by strict MCP schema
      });
      expect(extraField.actionResult.status).toBe("error");

      const unknownTool = await client.callTool("drop_database", {});
      expect(unknownTool.actionResult.status).toBe("error");
    } finally {
      await client.close();
    }
  });
});

describe("MCP service integration, order confirmation, and idempotency", () => {
  it("executes search, menu, recommendation, and cart CRUD via backend services", async () => {
    const { prisma } = createMockMcpPrisma();
    const client = await createTwiggyMcpClient({
      sessionId: "mcp_commerce_1",
      prisma,
      memoryStore: new ConversationMemoryStore(),
    });

    try {
      const searchRes = await client.callTool("search_restaurants", {
        city: "Bengaluru",
        isOpen: true,
      });
      expect(searchRes.actionResult.status).toBe("ok");
      expect(searchRes.actionResult.restaurants?.[0].id).toBe("R001");

      const menuRes = await client.callTool("get_restaurant_menu", {
        restaurantId: "R001",
        vegType: "veg",
      });
      expect(menuRes.actionResult.status).toBe("ok");
      expect(menuRes.actionResult.menu?.dishes).toHaveLength(2);

      const recRes = await client.callTool("recommend_dishes", {
        query: "spicy vegetarian dosa",
      });
      expect(recRes.actionResult.status).toBe("ok");
      expect(recRes.recommendations?.length).toBeGreaterThan(0);

      const addRes = await client.callTool("add_to_cart", {
        dishId: "D0001",
        quantity: 2,
      });
      expect(addRes.actionResult.status).toBe("ok");
      expect(addRes.actionResult.cart?.total).toBe(686);

      const updRes = await client.callTool("update_cart_quantity", {
        dishId: "D0001",
        quantity: 1,
      });
      expect(updRes.actionResult.cart?.total).toBe(343);

      const remRes = await client.callTool("remove_from_cart", {
        dishId: "D0001",
      });
      expect(remRes.actionResult.cart?.items).toEqual([]);
    } finally {
      await client.close();
    }
  });

  it("enforces order confirmation, idempotency protection, and session isolation", async () => {
    const { prisma, orders } = createMockMcpPrisma();
    const memoryStore = new ConversationMemoryStore();

    const clientA = await createTwiggyMcpClient({
      sessionId: "mcp_session_A",
      prisma,
      memoryStore,
    });
    const clientB = await createTwiggyMcpClient({
      sessionId: "mcp_session_B",
      prisma,
      memoryStore,
    });

    try {
      await clientA.callTool("add_to_cart", { dishId: "D0001", quantity: 1 });

      // First place_order must require confirmation even if confirmed=true is passed
      const preview = await clientA.callTool("place_order", {
        confirmed: true,
        idempotencyKey: "mcp_idem_1",
      });
      expect(preview.requiresConfirmation).toBe(true);
      expect(preview.actionResult.status).toBe("needs_confirmation");
      expect(orders.size).toBe(0);

      // Second place_order after preview confirmation succeeds
      const placed = await clientA.callTool("place_order", {
        confirmed: true,
        idempotencyKey: "mcp_idem_1",
      });
      expect(placed.actionResult.status).toBe("ok");
      const orderId = placed.actionResult.order?.id;
      expect(orderId).toBeTruthy();
      expect(orders.size).toBe(1);

      // Re-add item and attempt duplicate idempotencyKey -> must NOT create a second order
      await clientA.callTool("add_to_cart", { dishId: "D0002", quantity: 1 });
      const preview2 = await clientA.callTool("place_order", {
        confirmed: false,
      });
      expect(preview2.requiresConfirmation).toBe(true);

      const duplicate = await clientA.callTool("place_order", {
        confirmed: true,
        idempotencyKey: "mcp_idem_1",
      });
      expect(duplicate.actionResult.status).toBe("error");
      expect(duplicate.llmPayload.code).toBe("DUPLICATE_ORDER");
      expect(orders.size).toBe(1);

      // Session B cannot read Session A's order or cart
      const cartB = await clientB.callTool("get_cart", {});
      expect(cartB.actionResult.cart?.items).toEqual([]);

      const orderAccessB = await clientB.callTool("get_order_status", {
        orderId,
      });
      expect(orderAccessB.actionResult.status).toBe("rejected");
    } finally {
      await Promise.all([clientA.close(), clientB.close()]);
    }
  });

  it("handles database failures cleanly without leaking connection credentials", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenPrisma = {
      restaurant: {
        findMany: async () => {
          throw new Error(
            "FATAL: postgres://admin:topsecret@db.internal:5432/postgres"
          );
        },
        count: async () => 0,
        findUnique: async () => null,
      },
      dish: {
        findMany: async () => [],
        findUnique: async () => null,
      },
    } as unknown as AgentPrismaClient;

    const client = await createTwiggyMcpClient({
      sessionId: "mcp_db_err_1",
      prisma: brokenPrisma,
      memoryStore: new ConversationMemoryStore(),
    });

    try {
      const res = await client.callTool("search_restaurants", {
        city: "Bengaluru",
      });
      expect(res.actionResult.status).toBe("error");
      expect(JSON.stringify(res)).not.toContain("topsecret");
      expect(consoleSpy).toHaveBeenCalled();
      const logged = consoleSpy.mock.calls.flat().join(" ");
      expect(logged).not.toContain("topsecret");
      expect(logged).toContain("[REDACTED_DATABASE_URL]");
    } finally {
      await client.close();
      consoleSpy.mockRestore();
    }
  });
});
