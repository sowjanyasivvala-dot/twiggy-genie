import { NextResponse } from "next/server";
import type { AgentPrismaClient } from "@/agents/agent-tools";
import type { ConversationMemoryStore } from "@/agents/conversation-memory";
import {
  GeminiConfigError,
  type GeminiModelClient,
} from "@/agents/gemini-client";
import {
  AgentUpstreamError,
  runTwiggyAgentTurn,
} from "@/agents/twiggy-agent";
import { getPrismaClient } from "@/lib/prisma";
import { AgentChatRequestSchema } from "@/schemas/agent";
import {
  CommerceServiceError,
  parseJsonBody,
  validationErrorResponse,
} from "@/services/commerce-helpers";
import type { AgentChatResponse } from "@/types/agent";

export interface AgentHandlerDependencies {
  prisma?: AgentPrismaClient;
  geminiClient?: GeminiModelClient;
  memoryStore?: ConversationMemoryStore;
}

/**
 * Handles POST /api/agent/chat with strict validation, session isolation,
 * and structured error responses.
 */
export async function handleAgentChat(
  request: Request,
  deps: AgentHandlerDependencies = {}
): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await parseJsonBody(request);
  } catch (error) {
    if (error instanceof CommerceServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = AgentChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return validationErrorResponse(
      "Invalid agent chat request.",
      parsed.error.issues
    );
  }

  const sessionId = parsed.data.sessionId;

  try {
    const prisma =
      deps.prisma ?? (getPrismaClient() as unknown as AgentPrismaClient);

    const result = await runTwiggyAgentTurn(parsed.data, {
      prisma,
      geminiClient: deps.geminiClient,
      memoryStore: deps.memoryStore,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof GeminiConfigError) {
      const payload: AgentChatResponse = {
        sessionId,
        assistantMessage: error.message,
        detectedIntent: "configuration_required",
        recommendations: [],
        requestedAction: null,
        actionResult: null,
        requiresConfirmation: false,
        error: {
          code: error.code,
          message: error.message,
        },
      };
      return NextResponse.json(payload, { status: error.status });
    }

    if (error instanceof AgentUpstreamError) {
      const payload: AgentChatResponse = {
        sessionId,
        assistantMessage: error.message,
        detectedIntent: "agent_unavailable",
        recommendations: [],
        requestedAction: null,
        actionResult: null,
        requiresConfirmation: false,
        error: {
          code: error.code,
          message: error.message,
        },
      };
      return NextResponse.json(payload, { status: error.status });
    }

    const safeMessage =
      error instanceof Error
        ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
        : "Unknown error";
    console.error("Agent Chat API error:", safeMessage);

    const payload: AgentChatResponse = {
      sessionId,
      assistantMessage:
        "Something went wrong while processing your request. Please try again shortly.",
      detectedIntent: "internal_error",
      recommendations: [],
      requestedAction: null,
      actionResult: null,
      requiresConfirmation: false,
      error: {
        code: "AGENT_INTERNAL_ERROR",
        message: "Unable to process chat request right now.",
      },
    };
    return NextResponse.json(payload, { status: 500 });
  }
}
