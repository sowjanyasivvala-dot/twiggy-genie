import type { Content } from "@google/genai";
import type { AgentPrismaClient } from "@/agents/agent-tools";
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
  verifyAgentResponseGrounding,
} from "@/guardrails";
import {
  createTwiggyMcpClient,
  type TwiggyMcpToolClient,
} from "@/mcp/client";
import type { AgentChatRequest } from "@/schemas/agent";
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
  geminiClient?: GeminiModelClient;
  memoryStore?: ConversationMemoryStore;
  mcpClient?: TwiggyMcpToolClient;
}

function buildSessionContextNote(session: AgentSessionState): string {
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

  if (session.dietPreference || session.budgetPreference || session.allergenPreferences.length > 0) {
    parts.push(
      `savedPreferences=${JSON.stringify({
        diet: session.dietPreference,
        maxBudget: session.budgetPreference,
        allergens: session.allergenPreferences,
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
  userMessage: string
): Content[] {
  const contents: Content[] = session.turns.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  const contextNote = buildSessionContextNote(session);
  contents.push({
    role: "user",
    parts: [{ text: `${contextNote}\nUser request: ${userMessage}` }],
  });

  return contents;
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
        request.conversationId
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

  const gemini = deps.geminiClient ?? createGeminiClient();
  const mcpClient =
    deps.mcpClient ??
    (await createTwiggyMcpClient({
      sessionId: request.sessionId,
      prisma: deps.prisma,
      memoryStore,
      getTurnContext: () => ({
        userMessage: request.message,
        confirmOrderFlag: request.confirmOrder,
        isDirectMcpCall: false,
        userProfile: request.profile,
      }),
    }));
  const contents = buildConversationContents(session, request.message);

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
          throw error;
        }
        const safeError =
          error instanceof Error
            ? redactSensitiveOutput(
                error.message.replace(/:\/\/[^@]+@/g, "://***@")
              )
            : "Unknown Gemini error";
        console.error("Gemini API error:", safeError);

        if (error instanceof GeminiTimeoutError) {
          throw new AgentUpstreamError(
            "GEMINI_TIMEOUT",
            "The AI assistant timed out waiting for Gemini. Please try again shortly.",
            504
          );
        }

        throw new AgentUpstreamError(
          "GEMINI_API_ERROR",
          "The AI assistant could not reach Gemini right now. Please try again shortly."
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
            ? (call.args as Record<string, unknown>)
            : {};
        const outcome = await mcpClient.callTool(toolName, rawArgs);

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
