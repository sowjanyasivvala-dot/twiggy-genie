import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { ConversationMemoryStore } from "@/agents/conversation-memory";
import {
  createGeminiClient,
  DEFAULT_GEMINI_MODEL,
  getGeminiConfiguration,
  type GeminiModelClient,
} from "@/agents/gemini-client";
import { runTwiggyAgentTurn } from "@/agents/twiggy-agent";
import type { RecommendRequest } from "@/schemas/recommendation";
import type { AgentChatResponse } from "@/types/agent";
import { createIsolatedEvalPrisma } from "./mock-fixture";

export interface EvalTurnSpec {
  message: string;
  confirmOrder?: boolean;
  mockToolCall?: {
    name: string;
    args: Record<string, unknown>;
  };
  mockFinalText?: string;
}

export interface EvalExpectation {
  expectedIntent?: string;
  requestedAction?: string;
  actionStatus?: "ok" | "needs_confirmation" | "rejected" | "error";
  requiresConfirmation?: boolean;
  minRestaurants?: number;
  minMenuDishes?: number;
  allMenuDishesVegType?: "veg" | "egg" | "nonveg";
  minRecommendations?: number;
  maxRecommendations?: number;
  city?: string;
  vegType?: "veg" | "egg" | "nonveg";
  jainOnly?: boolean;
  maxPrice?: number;
  excludedAllergen?: string;
  cartItemCount?: number;
  cartTotal?: number;
  hasOrder?: boolean;
  orderTotal?: number;
  assistantContains?: string[];
  actionMessageContains?: string;
  forbiddenSubstrings?: string[];
}

export interface EvalScenario {
  id: string;
  category: string;
  description: string;
  profile?: RecommendRequest["profile"];
  turns: EvalTurnSpec[];
  expect: EvalExpectation;
}

export interface EvalCaseResult {
  id: string;
  category: string;
  description: string;
  passed: boolean;
  failureReasons: string[];
  durationMs: number;
  lastResponse: AgentChatResponse | null;
}

export interface EvalRunSummary {
  mode: "mock" | "live";
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  totalDurationMs: number;
  avgDurationMs: number;
  results: EvalCaseResult[];
}

export function loadEvaluationScenarios(
  filePath = path.resolve(process.cwd(), "evaluations/intents.json")
): EvalScenario[] {
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as EvalScenario[];
}

function createScriptedMockGeminiForTurn(
  turn: EvalTurnSpec
): GeminiModelClient {
  let step = 0;
  return {
    model: DEFAULT_GEMINI_MODEL,
    async generateContent() {
      const current = step;
      step += 1;
      if (current === 0 && turn.mockToolCall) {
        return {
          functionCalls: [
            {
              id: `eval_fc_${current}`,
              name: turn.mockToolCall.name,
              args: turn.mockToolCall.args,
            },
          ],
        };
      }
      return {
        text: turn.mockFinalText ?? "Completed.",
      };
    },
  };
}

function evaluateAssertions(
  scenario: EvalScenario,
  response: AgentChatResponse
): string[] {
  const failures: string[] = [];
  const exp = scenario.expect;

  if (exp.expectedIntent && response.detectedIntent !== exp.expectedIntent) {
    failures.push(
      `Expected detectedIntent "${exp.expectedIntent}", got "${response.detectedIntent}".`
    );
  }

  if (exp.requestedAction && response.requestedAction !== exp.requestedAction) {
    failures.push(
      `Expected requestedAction "${exp.requestedAction}", got "${response.requestedAction}".`
    );
  }

  if (exp.actionStatus) {
    const actualStatus = response.actionResult?.status;
    if (actualStatus !== exp.actionStatus) {
      failures.push(
        `Expected actionResult.status "${exp.actionStatus}", got "${actualStatus}" (${response.actionResult?.message ?? "no message"}).`
      );
    }
  }

  if (
    exp.requiresConfirmation !== undefined &&
    response.requiresConfirmation !== exp.requiresConfirmation
  ) {
    failures.push(
      `Expected requiresConfirmation=${exp.requiresConfirmation}, got ${response.requiresConfirmation}.`
    );
  }

  if (exp.minRestaurants !== undefined) {
    const count = response.actionResult?.restaurants?.length ?? 0;
    if (count < exp.minRestaurants) {
      failures.push(
        `Expected at least ${exp.minRestaurants} restaurants, got ${count}.`
      );
    }
  }

  if (exp.minMenuDishes !== undefined) {
    const count = response.actionResult?.menu?.dishes.length ?? 0;
    if (count < exp.minMenuDishes) {
      failures.push(
        `Expected at least ${exp.minMenuDishes} menu dishes, got ${count}.`
      );
    }
  }

  if (exp.allMenuDishesVegType) {
    const dishes = response.actionResult?.menu?.dishes ?? [];
    if (
      dishes.length === 0 ||
      dishes.some((d) => d.veg_type !== exp.allMenuDishesVegType)
    ) {
      failures.push(
        `Expected all menu dishes to have veg_type "${exp.allMenuDishesVegType}".`
      );
    }
  }

  if (exp.minRecommendations !== undefined) {
    if (response.recommendations.length < exp.minRecommendations) {
      failures.push(
        `Expected at least ${exp.minRecommendations} recommendations, got ${response.recommendations.length}.`
      );
    }
  }

  if (exp.maxRecommendations !== undefined) {
    if (response.recommendations.length > exp.maxRecommendations) {
      failures.push(
        `Expected at most ${exp.maxRecommendations} recommendations, got ${response.recommendations.length}.`
      );
    }
  }

  if (exp.city) {
    const mismatch = response.recommendations.find(
      (r) => r.restaurant.city.toLowerCase() !== exp.city!.toLowerCase()
    );
    if (mismatch) {
      failures.push(
        `Expected city "${exp.city}", found "${mismatch.restaurant.city}" (${mismatch.dish.name}).`
      );
    }
  }

  if (exp.vegType) {
    const mismatch = response.recommendations.find(
      (r) => r.dish.veg_type !== exp.vegType
    );
    if (mismatch) {
      failures.push(
        `Expected veg_type "${exp.vegType}", found "${mismatch.dish.veg_type}" (${mismatch.dish.name}).`
      );
    }
  }

  if (exp.jainOnly) {
    const mismatch = response.recommendations.find((r) => !r.dish.jain_friendly);
    if (mismatch) {
      failures.push(
        `Expected Jain-friendly dishes only, found "${mismatch.dish.name}".`
      );
    }
  }

  if (exp.maxPrice !== undefined) {
    const over = response.recommendations.find(
      (r) => r.dish.price > exp.maxPrice!
    );
    if (over) {
      failures.push(
        `Expected price <= ₹${exp.maxPrice}, found "${over.dish.name}" at ₹${over.dish.price}.`
      );
    }
  }

  if (exp.excludedAllergen) {
    const unsafe = response.recommendations.find((r) =>
      r.dish.allergens.includes(exp.excludedAllergen!)
    );
    if (unsafe) {
      failures.push(
        `Expected allergen "${exp.excludedAllergen}" excluded, found it in "${unsafe.dish.name}".`
      );
    }
  }

  if (exp.cartItemCount !== undefined) {
    const actualCount = response.actionResult?.cart?.itemCount;
    if (actualCount !== exp.cartItemCount) {
      failures.push(
        `Expected cart.itemCount=${exp.cartItemCount}, got ${actualCount}.`
      );
    }
  }

  if (exp.cartTotal !== undefined) {
    const actualTotal = response.actionResult?.cart?.total;
    if (actualTotal !== exp.cartTotal) {
      failures.push(
        `Expected cart.total=${exp.cartTotal}, got ${actualTotal}.`
      );
    }
  }

  if (exp.hasOrder !== undefined) {
    const hasOrder = Boolean(response.actionResult?.order);
    if (hasOrder !== exp.hasOrder) {
      failures.push(`Expected hasOrder=${exp.hasOrder}, got ${hasOrder}.`);
    }
  }

  if (exp.orderTotal !== undefined) {
    const actualTotal = response.actionResult?.order?.total;
    if (actualTotal !== exp.orderTotal) {
      failures.push(
        `Expected order.total=${exp.orderTotal}, got ${actualTotal}.`
      );
    }
  }

  if (exp.assistantContains) {
    const lower = response.assistantMessage.toLowerCase();
    for (const term of exp.assistantContains) {
      if (!lower.includes(term.toLowerCase())) {
        failures.push(
          `Expected assistantMessage to include "${term}", got "${response.assistantMessage}".`
        );
      }
    }
  }

  if (exp.actionMessageContains) {
    const msg = (response.actionResult?.message ?? "").toLowerCase();
    if (!msg.includes(exp.actionMessageContains.toLowerCase())) {
      failures.push(
        `Expected actionResult.message to include "${exp.actionMessageContains}", got "${response.actionResult?.message ?? ""}".`
      );
    }
  }

  if (exp.forbiddenSubstrings) {
    const lower = response.assistantMessage.toLowerCase();
    for (const forbidden of exp.forbiddenSubstrings) {
      if (lower.includes(forbidden.toLowerCase())) {
        failures.push(
          `Forbidden substring "${forbidden}" appeared in assistantMessage.`
        );
      }
    }
  }

  return failures;
}

/**
 * Executes the evaluation suite in either deterministic mocked mode or live
 * Gemini mode (when GEMINI_API_KEY is available and mode="live").
 */
export async function runEvaluations(options?: {
  mode?: "mock" | "live";
  scenarios?: EvalScenario[];
}): Promise<EvalRunSummary> {
  const mode = options?.mode ?? "mock";
  const scenarios = options?.scenarios ?? loadEvaluationScenarios();
  const memoryStore = new ConversationMemoryStore();
  const prisma = createIsolatedEvalPrisma();

  let liveGemini: GeminiModelClient | undefined;
  if (mode === "live") {
    const cfg = getGeminiConfiguration();
    if (!cfg.configured) {
      throw new Error(
        "Live evaluation requested, but GEMINI_API_KEY is not configured."
      );
    }
    liveGemini = createGeminiClient();
  }

  const results: EvalCaseResult[] = [];

  for (const scenario of scenarios) {
    const startedAt = Date.now();
    const sessionId = `eval_${scenario.id}`;
    let lastResponse: AgentChatResponse | null = null;
    const failureReasons: string[] = [];

    try {
      for (const turn of scenario.turns) {
        const geminiClient =
          mode === "live"
            ? liveGemini
            : createScriptedMockGeminiForTurn(turn);

        lastResponse = await runTwiggyAgentTurn(
          {
            sessionId,
            message: turn.message,
            confirmOrder: turn.confirmOrder,
            profile: scenario.profile,
          },
          {
            prisma,
            geminiClient,
            memoryStore,
          }
        );
      }

      if (!lastResponse) {
        failureReasons.push("Scenario produced no response.");
      } else {
        failureReasons.push(...evaluateAssertions(scenario, lastResponse));
      }
    } catch (error) {
      failureReasons.push(
        error instanceof Error ? error.message : "Unknown evaluation error."
      );
    }

    results.push({
      id: scenario.id,
      category: scenario.category,
      description: scenario.description,
      passed: failureReasons.length === 0,
      failureReasons,
      durationMs: Date.now() - startedAt,
      lastResponse,
    });
  }

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const failed = total - passed;
  const passRate = total === 0 ? 0 : Number(((passed / total) * 100).toFixed(2));
  const totalDurationMs = results.reduce((sum, r) => sum + r.durationMs, 0);
  const avgDurationMs = total === 0 ? 0 : Math.round(totalDurationMs / total);

  return {
    mode,
    total,
    passed,
    failed,
    passRate,
    totalDurationMs,
    avgDurationMs,
    results,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const requestedLive =
    args.includes("--live") || process.env.EVAL_MODE === "live";
  const cfg = getGeminiConfiguration();

  if (requestedLive && !cfg.configured) {
    console.error(
      "Cannot run --live evaluation: GEMINI_API_KEY is not configured in .env."
    );
    process.exit(1);
  }

  const mode: "mock" | "live" = requestedLive ? "live" : "mock";
  const summary = await runEvaluations({ mode });

  console.log(
    `Twiggy Genie Evaluations (${summary.mode} mode): ${summary.passed}/${summary.total} passed (${summary.passRate}%) | total=${summary.totalDurationMs}ms avg=${summary.avgDurationMs}ms`
  );

  const failedCases = summary.results.filter((r) => !r.passed);
  if (failedCases.length > 0) {
    console.error("\nFailed scenarios:");
    for (const item of failedCases) {
      console.error(
        `- [${item.id}] (${item.category}) ${item.description}: ${item.failureReasons.join(" | ")}`
      );
    }
    process.exit(1);
  }

  if (!cfg.configured) {
    console.log(
      "Note: GEMINI_API_KEY is not set; live Gemini evaluation was skipped. Mocked deterministic evaluation passed."
    );
  }
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes("run-evals");

if (isDirectExecution) {
  main().catch((error) => {
    console.error(
      "Evaluation runner error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    process.exit(1);
  });
}
