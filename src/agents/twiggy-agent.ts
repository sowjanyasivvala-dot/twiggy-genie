import { randomUUID } from "node:crypto";
import type { Content } from "@google/genai";
import {
  executeAgentTool,
  type AgentPrismaClient,
  type ToolExecutionOutcome,
} from "@/agents/agent-tools";
import {
  deriveConversationTitle,
  getAgentMemoryStore,
  hasConversationPersistence,
  PersistentConversationRepository,
  type AgentSessionState,
  type ConversationMemoryStore,
} from "@/agents/conversation-memory";
import {
  createGeminiClient,
  GeminiConfigError,
  GeminiTimeoutError,
  type GeminiModelClient,
} from "@/agents/gemini-client";
import {
  redactSensitiveOutput,
  TWIGGY_SYSTEM_PROMPT,
} from "@/agents/system-prompt";
import { AGENT_TOOL_DECLARATIONS } from "@/agents/tool-declarations";
import {
  classifyRequestScope,
  detectAmbiguousFoodRequest,
  resolveTurnConstraints,
  verifyAgentResponseGrounding,
  type LockedTurnConstraints,
} from "@/guardrails";
import { logError, logWarn } from "@/lib/logger";
import {
  createTwiggyMcpClient,
  type TwiggyMcpToolClient,
} from "@/mcp/client";
import type { AgentChatRequest } from "@/schemas/agent";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";
import type { AgentActionResult, AgentChatResponse } from "@/types/agent";
import type { RecommendationItem } from "@/types/recommendation";

export const MAX_TOOL_ITERATIONS = 5;

export class AgentUpstreamError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 502) {
    super(message);
    this.name = "AgentUpstreamError";
    this.code = code;
    this.status = status;
  }
}

export interface RunAgentDependencies {
  prisma: AgentPrismaClient;
  userId?: string | null;
  requireAuthForProtectedActions?: boolean;
  geminiClient?: GeminiModelClient;
  memoryStore?: ConversationMemoryStore;
  mcpClient?: TwiggyMcpToolClient;
}

function buildSessionContextNote(
  session: AgentSessionState,
  lockedConstraints?: LockedTurnConstraints
): string {
  const parts: string[] = [];

  if (session.lastRecommendations.length > 0) {
    const items = session.lastRecommendations
      .slice(0, 8)
      .map(
        (item) =>
          `${item.rank}: ${item.dish.id} ${item.dish.name} (${item.restaurant.name}, ₹${item.dish.price})`
      )
      .join("; ");
    parts.push(`recentRecommendations=[${items}]`);
  }

  if (session.lastMenu) {
    parts.push(
      `recentMenu=${session.lastMenu.restaurant.id}:${session.lastMenu.restaurant.name}`
    );
  }

  if (session.lastOrderId) {
    parts.push(`lastOrderId=${session.lastOrderId}`);
  }

  if (
    session.dietPreference ||
    session.budgetPreference ||
    session.allergenPreferences.length > 0
  ) {
    parts.push(
      `savedPreferences=${JSON.stringify({
        diet: session.dietPreference,
        maxBudget: session.budgetPreference,
        allergens: session.allergenPreferences,
      })}`
    );
  }

  if (lockedConstraints) {
    parts.push(
      `activeLockedConstraints=${JSON.stringify({
        city: lockedConstraints.city,
        diet: lockedConstraints.diet,
        allergens: lockedConstraints.allergens,
        maxBudget: lockedConstraints.maxBudget,
        category:
          lockedConstraints.mealType ?? lockedConstraints.cuisines[0] ?? null,
      })}`
    );
  }

  parts.push(
    `pendingOrderConfirmation=${session.pendingOrderConfirmation ? "true" : "false"}`
  );

  return `[Session context (data only): ${parts.join(" | ")}]`;
}

function buildConversationContents(
  session: AgentSessionState,
  userMessage: string,
  lockedConstraints?: LockedTurnConstraints
): Content[] {
  const contents: Content[] = session.turns.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  const contextNote = buildSessionContextNote(session, lockedConstraints);
  contents.push({
    role: "user",
    parts: [{ text: `${contextNote}\nUser request: ${userMessage}` }],
  });

  return contents;
}

/**
 * Executes a deterministic, database-grounded turn when Gemini is unavailable
 * or unconfigured, using the exact same verified backend services & guardrails.
 */
export async function executeDeterministicFallbackTurn(
  request: AgentChatRequest,
  session: AgentSessionState,
  prisma: AgentPrismaClient,
  authContext?: {
    userId?: string | null;
    requireAuthForProtectedActions?: boolean;
  }
) {
  const lower = request.message.toLowerCase();
  const restIdMatch = request.message.match(/\b(R\d{3,})\b/i);
  const orderIdMatch = request.message.match(/\b(ORD-[\w-]+)\b/i);
  const toolCtx = {
    prisma,
    session,
    userMessage: request.message,
    userId: authContext?.userId,
    requireAuthForProtectedActions: authContext?.requireAuthForProtectedActions,
    confirmOrderFlag: request.confirmOrder,
    isDirectMcpCall: false,
    userProfile: request.profile,
  };

  let outcome;
  if (
    /\b(cart|basket|bag|total)\b/i.test(lower) &&
    /\b(clear|empty|remove\s+all)\b/i.test(lower)
  ) {
    outcome = await executeAgentTool("remove_from_cart", { removeAll: true }, toolCtx);
  } else if (
    /\b(show|view|check|what'?s\s+in|what\s+is)\b.*\b(cart|basket|bag|total)\b|\bmy cart\b|\bmy total\b/i.test(
      lower
    )
  ) {
    outcome = await executeAgentTool("get_cart", {}, toolCtx);
  } else if (
    /\b(order\s+status|status\s+of\s+my\s+order|track)\b/i.test(lower) ||
    orderIdMatch
  ) {
    outcome = await executeAgentTool(
      "get_order_status",
      orderIdMatch ? { orderId: orderIdMatch[1] } : {},
      toolCtx
    );
  } else if (/\b(place|confirm|checkout)\b.*\b(order)\b/i.test(lower)) {
    outcome = await executeAgentTool(
      "place_order",
      {
        confirmed:
          request.confirmOrder === true || /\byes\b|\bconfirm\b/i.test(lower),
      },
      toolCtx
    );
  } else if (restIdMatch && /\b(menu|dishes|show)\b/i.test(lower)) {
    outcome = await executeAgentTool(
      "get_restaurant_menu",
      { restaurantId: restIdMatch[1].toUpperCase() },
      toolCtx
    );
  } else if (
    /\b(restaurants|places|kitchens)\b/i.test(lower) &&
    !/\bdishes\b|\bmenu\b/i.test(lower)
  ) {
    const parsed = parseNaturalLanguageRequest(request.message, request.profile);
    outcome = await executeAgentTool(
      "search_restaurants",
      {
        ...(parsed.extractedPreferences.city
          ? { city: parsed.extractedPreferences.city }
          : {}),
        ...(parsed.extractedPreferences.cuisines[0]
          ? { cuisine: parsed.extractedPreferences.cuisines[0] }
          : {}),
        isOpen: true,
        limit: 8,
      },
      toolCtx
    );
  } else {
    outcome = await executeAgentTool(
      "recommend_dishes",
      {
        query: request.message,
        limit: 6,
        ...(request.profile ? { profile: request.profile } : {}),
      },
      toolCtx
    );
  }

  let assistantText = outcome.actionResult.message ?? "";
  if (
    outcome.toolName === "recommend_dishes" &&
    outcome.recommendations &&
    outcome.recommendations.length > 0
  ) {
    const topLines = outcome.recommendations
      .slice(0, 3)
      .map(
        (r) =>
          `${r.dish.name} at ${r.restaurant.name} (${r.restaurant.city}, ₹${r.dish.price}, ${r.dish.rating.toFixed(1)}★)`
      )
      .join("; ");
    assistantText = `Showing database-verified matches (offline AI fallback): ${topLines}.`;
  } else if (
    outcome.toolName === "search_restaurants" &&
    outcome.actionResult.restaurants &&
    outcome.actionResult.restaurants.length > 0
  ) {
    const topRests = outcome.actionResult.restaurants
      .slice(0, 4)
      .map((r) => `${r.name} (${r.cuisine}, ${r.city}, ${r.rating.toFixed(1)}★)`)
      .join("; ");
    assistantText = `Found matching restaurants (offline AI fallback): ${topRests}.`;
  } else if (outcome.toolName === "get_cart" && outcome.actionResult.cart) {
    const c = outcome.actionResult.cart;
    assistantText =
      c.items.length === 0
        ? "Your cart is currently empty."
        : `Your cart has ${c.itemCount} item(s) totaling ₹${c.total}.`;
  }

  const grounded = verifyAgentResponseGrounding({
    assistantText: assistantText || "Here are the verified database results.",
    requestedAction: outcome.toolName,
    actionResult: outcome.actionResult,
    recommendations: outcome.recommendations ?? [],
    requiresConfirmation: outcome.requiresConfirmation,
  });

  return {
    assistantMessage: grounded,
    detectedIntent: `${outcome.detectedIntent}_fallback`,
    recommendations: outcome.recommendations ?? [],
    requestedAction: outcome.toolName,
    actionResult: outcome.actionResult,
    requiresConfirmation: outcome.requiresConfirmation,
  };
}

/**
 * Runs a single conversational turn through Gemini function calling, session
 * memory, and backend commerce/recommendation services.
 */
export async function runTwiggyAgentTurn(
  request: AgentChatRequest,
  deps: RunAgentDependencies
): Promise<AgentChatResponse> {
  const memoryStore = deps.memoryStore ?? getAgentMemoryStore();
  const persistentRepo =
    !deps.memoryStore && hasConversationPersistence(deps.prisma)
      ? new PersistentConversationRepository(deps.prisma)
      : null;

  const session = persistentRepo
    ? await persistentRepo.loadOrCreateSessionState(
        request.sessionId,
        request.conversationId,
        deps.userId
      )
    : memoryStore.getOrCreate(request.sessionId);

  if (persistentRepo) {
    const mirror = memoryStore.getOrCreate(request.sessionId);
    Object.assign(mirror, session);
  }

  async function saveConversationTurn(params: {
    assistantMessage: string;
    detectedIntent: string;
    requestedAction: string | null;
    recommendations: RecommendationItem[];
    actionResult: AgentActionResult | null;
    requiresConfirmation: boolean;
  }) {
    if (persistentRepo) {
      await persistentRepo.persistTurn({
        session,
        userMessage: request.message,
        assistantMessage: params.assistantMessage,
        assistantMetadata: {
          detectedIntent: params.detectedIntent,
          requestedAction: params.requestedAction,
          recommendations: params.recommendations,
          actionResult: params.actionResult,
          requiresConfirmation: params.requiresConfirmation,
          error: null,
        },
        profile: request.profile,
      });
    } else {
      if (session.title === "New Conversation") {
        session.title = deriveConversationTitle(request.message);
      }
      memoryStore.appendTurn(request.sessionId, "user", request.message);
      memoryStore.appendTurn(
        request.sessionId,
        "model",
        params.assistantMessage
      );
    }
  }

  const sessionHasContext =
    session.turns.length > 0 ||
    session.lastRecommendations.length > 0 ||
    session.lastMenu !== null ||
    session.pendingOrderConfirmation;

  const scope = classifyRequestScope(request.message, sessionHasContext);
  if (!scope.allowed && scope.refusalMessage) {
    const actionResult: AgentActionResult = {
      toolName:
        scope.category === "security_violation"
          ? "safety_guard"
          : "scope_guard",
      status: "rejected",
      message: scope.refusalMessage,
    };
    await saveConversationTurn({
      assistantMessage: scope.refusalMessage,
      detectedIntent: scope.detectedIntent,
      requestedAction: null,
      recommendations: [],
      actionResult,
      requiresConfirmation: false,
    });

    return {
      sessionId: request.sessionId,
      conversationId: session.conversationId,
      assistantMessage: scope.refusalMessage,
      detectedIntent: scope.detectedIntent,
      recommendations: [],
      requestedAction: null,
      actionResult,
      requiresConfirmation: false,
      error: null,
    };
  }

  if (request.confirmOrder !== true) {
    const ambiguity = detectAmbiguousFoodRequest(
      request.message,
      sessionHasContext,
      request.profile
    );
    if (ambiguity.isAmbiguous && ambiguity.clarifyingQuestion) {
      const actionResult: AgentActionResult = {
        toolName: "clarification_guard",
        status: "ok",
        message: ambiguity.clarifyingQuestion,
      };
      await saveConversationTurn({
        assistantMessage: ambiguity.clarifyingQuestion,
        detectedIntent: "clarify_request",
        requestedAction: null,
        recommendations: [],
        actionResult,
        requiresConfirmation: false,
      });

      return {
        sessionId: request.sessionId,
        conversationId: session.conversationId,
        assistantMessage: ambiguity.clarifyingQuestion,
        detectedIntent: "clarify_request",
        recommendations: [],
        requestedAction: null,
        actionResult,
        requiresConfirmation: false,
        error: null,
      };
    }
  }

  // Deterministic confirmation shortcut when user explicitly confirms via UI button.
  if (request.confirmOrder === true && session.pendingOrderConfirmation) {
    const ownedMcpClient =
      deps.mcpClient ??
      (await createTwiggyMcpClient({
        sessionId: request.sessionId,
        prisma: deps.prisma,
        memoryStore,
        getTurnContext: () => ({
          userMessage: request.message,
          userId: deps.userId,
          requireAuthForProtectedActions: deps.requireAuthForProtectedActions,
          confirmOrderFlag: true,
          isDirectMcpCall: false,
          userProfile: request.profile,
        }),
      }));

    try {
      const outcome = await ownedMcpClient.callTool("place_order", {
        confirmed: true,
      });

      if (persistentRepo) {
        const mirror = memoryStore.get(request.sessionId);
        if (mirror) {
          session.lastOrderId = mirror.lastOrderId;
          session.pendingOrderConfirmation = mirror.pendingOrderConfirmation;
        }
      }

      const assistantMessage =
        outcome.actionResult.status === "ok" && outcome.actionResult.order
          ? `Order ${outcome.actionResult.order.id} is confirmed for ₹${outcome.actionResult.order.total}. Estimated delivery ETA: ${outcome.actionResult.order.estimatedEtaMinutes} mins.`
          : (outcome.actionResult.message ?? "Could not place order.");

      await saveConversationTurn({
        assistantMessage,
        detectedIntent: outcome.detectedIntent,
        requestedAction: "place_order",
        recommendations: [],
        actionResult: outcome.actionResult,
        requiresConfirmation: outcome.requiresConfirmation,
      });

      return {
        sessionId: request.sessionId,
        conversationId: session.conversationId,
        assistantMessage,
        detectedIntent: outcome.detectedIntent,
        recommendations: [],
        requestedAction: "place_order",
        actionResult: outcome.actionResult,
        requiresConfirmation: outcome.requiresConfirmation,
        error: null,
      };
    } finally {
      if (!deps.mcpClient) {
        await ownedMcpClient.close();
      }
    }
  }

  const gemini = (() => {
    try {
      return deps.geminiClient ?? createGeminiClient();
    } catch (err) {
      if (request.fallbackOnUnavailable && err instanceof GeminiConfigError) {
        logWarn("gemini_unconfigured_using_fallback", {
          sessionId: request.sessionId,
        });
        return null;
      }
      throw err;
    }
  })();

  if (!gemini) {
    const fallback = await executeDeterministicFallbackTurn(
      request,
      session,
      deps.prisma,
      {
        userId: deps.userId,
        requireAuthForProtectedActions: deps.requireAuthForProtectedActions,
      }
    );
    await saveConversationTurn(fallback);
    return {
      sessionId: request.sessionId,
      conversationId: session.conversationId,
      ...fallback,
      error: null,
    };
  }

  const turnConstraints = resolveTurnConstraints({
    userMessage: request.message,
    explicitProfile: request.profile,
    session,
  });

  const mcpClient =
    deps.mcpClient ??
    (await createTwiggyMcpClient({
      sessionId: request.sessionId,
      prisma: deps.prisma,
      memoryStore,
      getTurnContext: () => ({
        userMessage: request.message,
        userId: deps.userId,
        requireAuthForProtectedActions: deps.requireAuthForProtectedActions,
        confirmOrderFlag: request.confirmOrder,
        isDirectMcpCall: false,
        userProfile: request.profile,
      }),
    }));
  const contents = buildConversationContents(
    session,
    request.message,
    turnConstraints
  );

  const mutatingToolNames = new Set([
    "add_to_cart",
    "update_cart_quantity",
    "remove_from_cart",
    "place_order",
  ]);
  const turnIdempotencySeed = randomUUID();
  const mutatedCallsInTurn = new Map<string, ToolExecutionOutcome>();
  let hasCompletedMutationInTurn = false;
  let lastEmptyRecommendOutcome: ToolExecutionOutcome | null = null;

  let detectedIntent = "general_food_assistance";
  let recommendations: RecommendationItem[] = [];
  let requestedAction: string | null = null;
  let actionResult: AgentActionResult | null = null;
  let requiresConfirmation = false;
  let finalText = "";

  try {
    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
      let response;
      try {
        response = await gemini.generateContent({
          model: gemini.model,
          contents,
          config: {
            systemInstruction: TWIGGY_SYSTEM_PROMPT,
            tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
            temperature: 0.2,
          },
        });
      } catch (error) {
        if (error instanceof GeminiConfigError) {
          if (request.fallbackOnUnavailable && !hasCompletedMutationInTurn) {
            const fallback = await executeDeterministicFallbackTurn(
              request,
              session,
              deps.prisma
            );
            await saveConversationTurn(fallback);
            return {
              sessionId: request.sessionId,
              conversationId: session.conversationId,
              ...fallback,
              error: null,
            };
          }
          throw error;
        }

        const safeError =
          error instanceof Error
            ? redactSensitiveOutput(
                error.message.replace(/:\/\/[^\s"'@]+@/g, "://***@")
              )
            : "Unknown Gemini error";
        logError("gemini_api_failure", safeError, {
          sessionId: request.sessionId,
        });

        if (request.fallbackOnUnavailable) {
          if (hasCompletedMutationInTurn && actionResult) {
            finalText =
              actionResult.message ??
              "Your requested cart or order action has completed.";
            break;
          }
          const fallback = await executeDeterministicFallbackTurn(
            request,
            session,
            deps.prisma
          );
          await saveConversationTurn(fallback);
          return {
            sessionId: request.sessionId,
            conversationId: session.conversationId,
            ...fallback,
            error: null,
          };
        }

        if (error instanceof GeminiTimeoutError) {
          throw new AgentUpstreamError(
            "GEMINI_TIMEOUT",
            "The AI assistant timed out waiting for Gemini after retries. Please try again shortly.",
            504
          );
        }

        throw new AgentUpstreamError(
          "GEMINI_API_ERROR",
          "The AI assistant could not reach Gemini right now after multiple retries. Please try again shortly."
        );
      }

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        finalText = (response.text ?? "").trim();
        break;
      }

      const modelContent = response.candidates?.[0]?.content ?? {
        role: "model",
        parts: calls.map((fc) => ({ functionCall: fc })),
      };
      contents.push(modelContent);

      const responseParts = [];
      for (const call of calls) {
        const toolName = call.name ?? "";
        const rawArgs =
          call.args && typeof call.args === "object" && !Array.isArray(call.args)
            ? { ...(call.args as Record<string, unknown>) }
            : {};

        if (
          toolName === "place_order" &&
          typeof rawArgs.idempotencyKey !== "string"
        ) {
          rawArgs.idempotencyKey = `turn_${request.sessionId}_${turnIdempotencySeed}`;
        }

        let outcome: ToolExecutionOutcome;
        if (toolName === "recommend_dishes" && lastEmptyRecommendOutcome) {
          outcome = lastEmptyRecommendOutcome;
        } else if (mutatingToolNames.has(toolName)) {
          const mutationKey = `${toolName}:${JSON.stringify(rawArgs)}`;
          const cached = mutatedCallsInTurn.get(mutationKey);
          if (cached) {
            outcome = cached;
          } else {
            outcome = await mcpClient.callTool(toolName, rawArgs);
            if (outcome.actionResult.status === "ok") {
              mutatedCallsInTurn.set(mutationKey, outcome);
              hasCompletedMutationInTurn = true;
            }
          }
        } else {
          outcome = await mcpClient.callTool(toolName, rawArgs);
        }

        if (
          toolName === "recommend_dishes" &&
          outcome.llmPayload?.status === "no_results"
        ) {
          lastEmptyRecommendOutcome = outcome;
        }

        requestedAction = outcome.toolName;
        actionResult = outcome.actionResult;
        if (outcome.detectedIntent !== "tool_error") {
          detectedIntent = outcome.detectedIntent;
        }
        if (outcome.recommendations) {
          recommendations = outcome.recommendations;
        }
        if (outcome.requiresConfirmation) {
          requiresConfirmation = true;
        }

        responseParts.push({
          functionResponse: {
            ...(call.id ? { id: call.id } : {}),
            name: outcome.toolName,
            response: { output: outcome.llmPayload },
          },
        });
      }

      contents.push({
        role: "user",
        parts: responseParts,
      });
    }
  } finally {
    if (!deps.mcpClient) {
      await mcpClient.close();
    }
  }

  if (persistentRepo) {
    const mirror = memoryStore.get(request.sessionId);
    if (mirror) {
      session.lastQuery = mirror.lastQuery;
      session.lastPreferences = mirror.lastPreferences;
      session.lastRecommendations = mirror.lastRecommendations;
      session.lastMenu = mirror.lastMenu;
      session.lastOrderId = mirror.lastOrderId;
      session.pendingOrderConfirmation = mirror.pendingOrderConfirmation;
    }
  }

  if (!finalText) {
    finalText =
      actionResult?.message ??
      (recommendations.length > 0
        ? `I found ${recommendations.length} matching dish options for you.`
        : "How can I help with your food order today?");
  }

  const safeAssistantMessage = verifyAgentResponseGrounding({
    assistantText: finalText,
    requestedAction,
    actionResult,
    recommendations,
    requiresConfirmation,
  });

  await saveConversationTurn({
    assistantMessage: safeAssistantMessage,
    detectedIntent,
    requestedAction,
    recommendations,
    actionResult,
    requiresConfirmation,
  });

  return {
    sessionId: request.sessionId,
    conversationId: session.conversationId,
    assistantMessage: safeAssistantMessage,
    detectedIntent,
    recommendations,
    requestedAction,
    actionResult,
    requiresConfirmation,
    error: null,
  };
}
