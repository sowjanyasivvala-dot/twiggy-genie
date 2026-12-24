import { describe, expect, it, vi } from "vitest";
import {
  handleCreateConversation,
  handleDeleteConversation,
  handleGetConversation,
  handleListConversations,
} from "@/agents/conversation-handlers";
import {
  PersistentConversationRepository,
  type ConversationMessagePrismaRow,
  type ConversationPrismaClient,
  type ConversationPrismaRow,
} from "@/agents/conversation-memory";
import {
  GeminiTimeoutError,
  isTransientGeminiError,
  withGeminiResilience,
  type GeminiModelClient,
} from "@/agents/gemini-client";
import { runTwiggyAgentTurn } from "@/agents/twiggy-agent";
import type { AgentPrismaClient } from "@/agents/agent-tools";

function createInMemoryConversationPrisma(): ConversationPrismaClient {
  const conversations = new Map<string, ConversationPrismaRow>();
  const messages = new Map<string, ConversationMessagePrismaRow[]>();
  let convSeq = 1;
  let msgSeq = 1;

  return {
    conversation: {
      findMany: async ({ where, take }) => {
        const list = Array.from(conversations.values())
          .filter((c) => c.session_id === where.session_id)
          .sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime())
          .slice(0, take ?? 30)
          .map((c) => ({
            ...c,
            _count: { messages: (messages.get(c.id) ?? []).length },
          }));
        return list;
      },
      findFirst: async ({ where, orderBy }) => {
        const matches = Array.from(conversations.values()).filter((c) => {
          if (c.session_id !== where.session_id) return false;
          if (where.id && c.id !== where.id) return false;
          return true;
        });
        if (orderBy?.updated_at === "desc") {
          matches.sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime());
        }
        const found = matches[0];
        if (!found) return null;
        const msgs = [...(messages.get(found.id) ?? [])];
        return {
          ...found,
          messages: msgs,
          _count: { messages: msgs.length },
        };
      },
      create: async ({ data }) => {
        const now = new Date();
        const row: ConversationPrismaRow = {
          id: `conv_${convSeq++}`,
          session_id: data.session_id,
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
          created_at: now,
          updated_at: now,
        };
        conversations.set(row.id, row);
        messages.set(row.id, []);
        return { ...row, _count: { messages: 0 } };
      },
      update: async ({ where, data }) => {
        const row = conversations.get(where.id);
        if (!row) throw new Error("Conversation not found");
        Object.assign(row, data, { updated_at: new Date() });
        return row;
      },
      deleteMany: async ({ where }) => {
        const row = conversations.get(where.id);
        if (!row || row.session_id !== where.session_id) {
          return { count: 0 };
        }
        conversations.delete(where.id);
        messages.delete(where.id);
        return { count: 1 };
      },
    },
    conversationMessage: {
      create: async ({ data }) => {
        const row: ConversationMessagePrismaRow = {
          id: `msg_${msgSeq++}`,
          conversation_id: data.conversation_id,
          role: data.role,
          content: data.content,
          metadata: data.metadata ?? null,
          created_at: new Date(),
        };
        const list = messages.get(data.conversation_id) ?? [];
        list.push(row);
        messages.set(data.conversation_id, list);
        return row;
      },
    },
  };
}

describe("Gemini bounded retries and timeout resilience", () => {
  it("retries transient provider errors up to maxRetries and succeeds", async () => {
    let attempts = 0;
    const flakyClient: GeminiModelClient = {
      model: "gemini-2.5-flash",
      async generateContent() {
        attempts += 1;
        if (attempts < 3) {
          throw new Error("503 Service Unavailable");
        }
        return { text: "Recovered response" };
      },
    };

    const resilient = withGeminiResilience(flakyClient, {
      timeoutMs: 2000,
      maxRetries: 2,
      baseDelayMs: 5,
    });

    const result = await resilient.generateContent({
      model: "gemini-2.5-flash",
      contents: [],
    });
    expect(result.text).toBe("Recovered response");
    expect(attempts).toBe(3);
  });

  it("does not retry non-transient 401/invalid-key errors and enforces timeouts", async () => {
    expect(isTransientGeminiError(new Error("401 API_KEY_INVALID"))).toBe(
      false
    );
    expect(isTransientGeminiError(new GeminiTimeoutError(1000))).toBe(true);

    let authAttempts = 0;
    const badAuthClient: GeminiModelClient = {
      model: "gemini-2.5-flash",
      async generateContent() {
        authAttempts += 1;
        throw new Error("401 API_KEY_INVALID");
      },
    };

    const resilientAuth = withGeminiResilience(badAuthClient, {
      maxRetries: 2,
      baseDelayMs: 5,
    });
    await expect(
      resilientAuth.generateContent({ model: "gemini-2.5-flash", contents: [] })
    ).rejects.toThrow(/401/);
    expect(authAttempts).toBe(1);

    const slowClient: GeminiModelClient = {
      model: "gemini-2.5-flash",
      async generateContent() {
        return new Promise((resolve) =>
          setTimeout(() => resolve({ text: "Too late" }), 200)
        );
      },
    };
    const timedClient = withGeminiResilience(slowClient, {
      timeoutMs: 20,
      maxRetries: 0,
    });
    await expect(
      timedClient.generateContent({ model: "gemini-2.5-flash", contents: [] })
    ).rejects.toBeInstanceOf(GeminiTimeoutError);
  });
});

describe("PostgreSQL persistent conversation memory and APIs", () => {
  it("persists turns, preferences, and recommendations across separate repository instances", async () => {
    const convPrisma = createInMemoryConversationPrisma();
    const dishAndRestPrisma = {
      ...convPrisma,
      dish: {
        findMany: async () => [
          {
            id: "D0001",
            restaurant_id: "R001",
            name: "Mysore Masala Dosa",
            veg_type: "veg",
            jain_friendly: false,
            spice_level: 4,
            allergens: [],
            price: 135,
            prep_minutes: 10,
            rating: 4.7,
            restaurant: {
              id: "R001",
              name: "Chaat Hub 1",
              city: "Bengaluru",
              cuisine: "South Indian",
              rating: 4.7,
              open_hours: "10:00-23:00",
              is_open: true,
              price_band: 2,
            },
          },
        ],
        findUnique: async () => null,
      },
      restaurant: {
        findMany: async () => [],
        count: async () => 0,
        findUnique: async () => null,
      },
    } as unknown as AgentPrismaClient;

    const geminiTurn1: GeminiModelClient = {
      model: "gemini-2.5-flash",
      generateContent: vi
        .fn()
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "fc1",
              name: "recommend_dishes",
              args: { query: "spicy vegetarian dosa in Bengaluru" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Mysore Masala Dosa at Chaat Hub 1 is ₹135.",
        }),
    };

    const res1 = await runTwiggyAgentTurn(
      {
        sessionId: "persist_sess_1",
        message: "Suggest spicy vegetarian dosa in Bengaluru",
        profile: { diet: "veg", maxBudget: 200 },
      },
      { prisma: dishAndRestPrisma, geminiClient: geminiTurn1 }
    );

    expect(res1.conversationId).toBe("conv_1");

    // Simulate server restart: instantiate a brand new repository over the same DB store
    const restartedRepo = new PersistentConversationRepository(convPrisma);
    const reloaded = await restartedRepo.loadOrCreateSessionState(
      "persist_sess_1",
      res1.conversationId
    );

    expect(reloaded.turns).toHaveLength(2);
    expect(reloaded.dietPreference).toBe("veg");
    expect(reloaded.budgetPreference).toBe(200);
    expect(reloaded.lastRecommendations).toHaveLength(1);
    expect(reloaded.title).toContain("Suggest spicy vegetarian dosa");
  });

  it("supports listing, creating, reading, isolating, and deleting conversations via API handlers", async () => {
    const convPrisma = createInMemoryConversationPrisma();

    const createRes = await handleCreateConversation(
      new Request("http://localhost/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "sess_hist_A",
          title: "Hyderabad Biryani Hunt",
          dietPreference: "veg",
          budgetPreference: 250,
        }),
      }),
      convPrisma
    );
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();
    const convId = createdBody.conversation.id as string;

    const listRes = await handleListConversations(
      new Request("http://localhost/api/conversations?sessionId=sess_hist_A"),
      convPrisma
    );
    const listBody = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listBody.conversations).toHaveLength(1);
    expect(listBody.conversations[0].title).toBe("Hyderabad Biryani Hunt");

    // Session B cannot read or delete Session A's conversation
    const crossGet = await handleGetConversation(
      new Request(
        `http://localhost/api/conversations/${convId}?sessionId=sess_hist_B`
      ),
      convId,
      convPrisma
    );
    expect(crossGet.status).toBe(404);

    const crossDelete = await handleDeleteConversation(
      new Request(
        `http://localhost/api/conversations/${convId}?sessionId=sess_hist_B`,
        { method: "DELETE" }
      ),
      convId,
      convPrisma
    );
    expect(crossDelete.status).toBe(404);

    // Session A deletes its own conversation
    const delRes = await handleDeleteConversation(
      new Request(
        `http://localhost/api/conversations/${convId}?sessionId=sess_hist_A`,
        { method: "DELETE" }
      ),
      convId,
      convPrisma
    );
    expect(delRes.status).toBe(200);

    const listAfter = await handleListConversations(
      new Request("http://localhost/api/conversations?sessionId=sess_hist_A"),
      convPrisma
    );
    const listAfterBody = await listAfter.json();
    expect(listAfterBody.conversations).toEqual([]);
  });
});
