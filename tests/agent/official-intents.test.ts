import { describe, expect, it, vi } from "vitest";
import { handleAgentChat } from "@/agents/agent-handler";
import { ConversationMemoryStore } from "@/agents/conversation-memory";
import { GeminiTimeoutError, type GeminiModelClient } from "@/agents/gemini-client";
import { handleHealthCheck } from "@/app/api/health/route";
import { recommendFood } from "@/services/recommendation-engine";
import {
  createOfficialCatalogPrisma,
  runOfficialIntentEvaluation,
} from "../../evaluations/run-official-intents";

describe("Official 40-intent evaluation (data/intents.json)", () => {
  it("evaluates all 40 official intents against the 120-restaurant / 3,000-dish catalog", async () => {
    const summary = await runOfficialIntentEvaluation({
      mode: "deterministic",
    });

    expect(summary.total).toBe(40);
    expect(summary.passed).toBe(38);
    expect(summary.accuracy).toBe(95);

    // Verify #20 (Mumbai) and #34 (Hyderabad) ("a dessert under 150") fail honestly
    // due to 0 matching open catalog desserts rather than substituting Street Food or over-budget dishes
    const case20 = summary.results.find((r) => r.id === 20);
    expect(case20?.passed).toBe(false);
    expect(case20?.failures[0]).toContain("got 0");

    const case34 = summary.results.find((r) => r.id === 34);
    expect(case34?.passed).toBe(false);
    expect(case34?.failures[0]).toContain("got 0");
  });
});

describe("End-to-End AI Scenarios over full official catalog", () => {
  it("handles Hyderabad biryani search, veg/Jain/budget filters, menu retrieval, follow-ups, empty results, and timeouts", async () => {
    const prisma = createOfficialCatalogPrisma();
    const memoryStore = new ConversationMemoryStore();

    const scriptedGemini: GeminiModelClient = {
      model: "gemini-2.5-flash",
      generateContent: vi
        .fn()
        // Turn 1: Hyderabad biryani restaurant search
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "s1",
              name: "search_restaurants",
              args: { city: "Hyderabad", cuisine: "Biryani", isOpen: true },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Here are open Biryani restaurants in Hyderabad.",
        })
        // Turn 2: Jain-friendly dishes
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "s2",
              name: "recommend_dishes",
              args: { query: "Jain friendly food in Bengaluru" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Here are Jain-friendly dishes in Bengaluru.",
        })
        // Turn 3: Follow-up budget constraint (inherits Jain + Bengaluru)
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "s3",
              name: "recommend_dishes",
              args: { query: "under ₹250" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Filtered to Jain-friendly dishes under ₹250.",
        })
        // Turn 4: Menu retrieval for R001
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "s4",
              name: "get_restaurant_menu",
              args: { restaurantId: "R001" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Loaded Chaat Hub 1 menu (25 dishes).",
        })
        // Turn 5: Empty results (dessert under 150 in Hyderabad)
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "s5",
              name: "recommend_dishes",
              args: { query: "a dessert under 150 in Hyderabad" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "No matching dishes were found under ₹150 in Hyderabad.",
        }),
    };

    const t1 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_e2e_1",
          message: "Show me biryani restaurants in Hyderabad",
        }),
      }),
      { prisma, geminiClient: scriptedGemini, memoryStore }
    );
    const b1 = await t1.json();
    expect(t1.status).toBe(200);
    expect(b1.actionResult.restaurants.length).toBeGreaterThan(0);

    const t2 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_e2e_1",
          message: "Find Jain friendly food in Bengaluru",
        }),
      }),
      { prisma, geminiClient: scriptedGemini, memoryStore }
    );
    const b2 = await t2.json();
    expect(
      b2.recommendations.every(
        (r: { dish: { jain_friendly: boolean } }) => r.dish.jain_friendly
      )
    ).toBe(true);

    const t3 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_e2e_1",
          message: "under ₹250",
        }),
      }),
      { prisma, geminiClient: scriptedGemini, memoryStore }
    );
    const b3 = await t3.json();
    expect(
      b3.recommendations.every(
        (r: { dish: { price: number; jain_friendly: boolean } }) =>
          r.dish.price <= 250 && r.dish.jain_friendly
      )
    ).toBe(true);

    const t4 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_e2e_1",
          message: "Show the menu of R001",
        }),
      }),
      { prisma, geminiClient: scriptedGemini, memoryStore }
    );
    const b4 = await t4.json();
    expect(b4.actionResult.menu.dishes).toHaveLength(25);

    const t5 = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_e2e_1",
          message: "Find a dessert under 150 in Hyderabad",
        }),
      }),
      { prisma, geminiClient: scriptedGemini, memoryStore }
    );
    const b5 = await t5.json();
    expect(b5.recommendations).toEqual([]);

    // Timeout returns 504 GEMINI_TIMEOUT cleanly
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const timeoutClient: GeminiModelClient = {
      model: "gemini-2.5-flash",
      generateContent: async () => {
        throw new GeminiTimeoutError(25000);
      },
    };
    const timeoutRes = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p11_timeout",
          message: "Suggest biryani in Hyderabad",
        }),
      }),
      { prisma, geminiClient: timeoutClient, memoryStore }
    );
    const timeoutBody = await timeoutRes.json();
    expect(timeoutRes.status).toBe(504);
    expect(timeoutBody.error.code).toBe("GEMINI_TIMEOUT");
    consoleSpy.mockRestore();
  });

  it("reports healthy status on GET /api/health without leaking credentials", async () => {
    const okRes = await handleHealthCheck({
      restaurant: { count: async () => 120 },
      dish: { count: async () => 3000 },
    });
    const okBody = await okRes.json();
    expect(okRes.status).toBe(200);
    expect(okBody.status).toBe("ok");
    expect(okBody.catalog).toEqual({ restaurants: 120, dishes: 3000 });

    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failRes = await handleHealthCheck({
      restaurant: {
        count: async () => {
          throw new Error("postgres://user:secret@host/db");
        },
      },
      dish: { count: async () => 0 },
    });
    const failBody = await failRes.json();
    expect(failRes.status).toBe(503);
    expect(failBody.status).toBe("degraded");
    expect(JSON.stringify(failBody)).not.toContain("secret");
    consoleSpy.mockRestore();
  });

  it("handles Intent #34 ('a dessert under 150' in Hyderabad) honestly with DB-verified alternatives and anti-hallucination guardrails", async () => {
    const prisma = createOfficialCatalogPrisma();
    const memoryStore = new ConversationMemoryStore();

    const rec = await recommendFood(prisma, {
      query: "a dessert under 150",
      page: 1,
      limit: 6,
      profile: {
        diet: "veg",
        allergens: ["tree_nut"],
        city: "Hyderabad",
      },
    });

    expect(rec.status).toBe("no_results");
    expect(rec.recommendations).toEqual([]);
    expect(rec.noResultsGuidance).toBeDefined();
    expect(rec.noResultsGuidance!.message).toContain("Hyderabad");
    expect(rec.noResultsGuidance!.message).toContain("₹150");
    expect(rec.noResultsGuidance!.alternatives.length).toBeGreaterThan(0);
    expect(
      rec.noResultsGuidance!.alternatives.some(
        (alt) => alt.city === "Hyderabad" && alt.price >= 184
      )
    ).toBe(true);
    expect(
      rec.noResultsGuidance!.alternatives.some(
        (alt) => alt.cuisine === "Desserts" && alt.price <= 150
      )
    ).toBe(true);

    // Even if an LLM hallucinates a fake ₹99 price on empty results, response guard overrides with backend DB truth
    const hallucinatingGemini: GeminiModelClient = {
      model: "gemini-2.5-flash",
      generateContent: vi
        .fn()
        .mockResolvedValueOnce({
          functionCalls: [
            {
              id: "c34",
              name: "recommend_dishes",
              args: { query: "a dessert under 150" },
            },
          ],
        })
        .mockResolvedValueOnce({
          text: "Try our imaginary Velvet Cake for ₹99 in Hyderabad!",
        }),
    };

    const res = await handleAgentChat(
      new Request("http://localhost/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "p12_case34",
          message: "a dessert under 150",
          profile: {
            diet: "veg",
            allergens: ["tree_nut"],
            city: "Hyderabad",
          },
        }),
      }),
      { prisma, geminiClient: hallucinatingGemini, memoryStore }
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.recommendations).toEqual([]);
    expect(body.assistantMessage).not.toContain("₹99");
    expect(body.assistantMessage).toContain("couldn't find any available");
    expect(body.assistantMessage).toContain("Hyderabad");
    expect(body.assistantMessage).toContain("₹150");
    expect(body.assistantMessage).toContain("increase your budget");
  });
});
