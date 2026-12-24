import { NextResponse } from "next/server";
import {
  PersistentConversationRepository,
  type ConversationPrismaClient,
} from "@/agents/conversation-memory";
import { getPrismaClient } from "@/lib/prisma";
import {
  AgentSessionIdSchema,
  ConversationIdSchema,
  CreateConversationSchema,
} from "@/schemas/agent";
import {
  CommerceServiceError,
  handleCommerceError,
  parseJsonBody,
  validationErrorResponse,
} from "@/services/commerce-helpers";

function resolveRequiredAgentSessionId(request: Request): string {
  const { searchParams } = new URL(request.url);
  const candidate =
    searchParams.get("sessionId") ?? request.headers.get("x-session-id") ?? "";

  const parsed = AgentSessionIdSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new CommerceServiceError(
      400,
      "INVALID_SESSION_ID",
      parsed.error.issues[0]?.message ?? "A valid sessionId is required."
    );
  }
  return parsed.data;
}

/**
 * Handles GET /api/conversations?sessionId=...
 */
export async function handleListConversations(
  request: Request,
  prismaClient?: ConversationPrismaClient
): Promise<NextResponse> {
  try {
    const sessionId = resolveRequiredAgentSessionId(request);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const repo = new PersistentConversationRepository(prisma);
    const conversations = await repo.listConversations(sessionId);
    return NextResponse.json({ conversations }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "List Conversations API");
  }
}

/**
 * Handles POST /api/conversations
 */
export async function handleCreateConversation(
  request: Request,
  prismaClient?: ConversationPrismaClient
): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const parsed = CreateConversationSchema.safeParse(body);
    if (!parsed.success) {
      return validationErrorResponse(
        "Invalid create conversation request.",
        parsed.error.issues
      );
    }

    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const repo = new PersistentConversationRepository(prisma);
    const conversation = await repo.createConversation(parsed.data.sessionId, {
      title: parsed.data.title,
      dietPreference: parsed.data.dietPreference,
      budgetPreference: parsed.data.budgetPreference,
      allergenPreferences: parsed.data.allergenPreferences,
    });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    return handleCommerceError(error, "Create Conversation API");
  }
}

/**
 * Handles GET /api/conversations/[id]?sessionId=...
 */
export async function handleGetConversation(
  request: Request,
  rawId: string,
  prismaClient?: ConversationPrismaClient
): Promise<NextResponse> {
  const idParsed = ConversationIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse(
      "Invalid conversation ID.",
      idParsed.error.issues
    );
  }

  try {
    const sessionId = resolveRequiredAgentSessionId(request);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const repo = new PersistentConversationRepository(prisma);
    const conversation = await repo.getConversationDetail(
      sessionId,
      idParsed.data
    );
    if (!conversation) {
      return NextResponse.json(
        {
          error: `Conversation "${idParsed.data}" was not found for this session.`,
          code: "CONVERSATION_NOT_FOUND",
        },
        { status: 404 }
      );
    }
    return NextResponse.json({ conversation }, { status: 200 });
  } catch (error) {
    return handleCommerceError(error, "Get Conversation API");
  }
}

/**
 * Handles DELETE /api/conversations/[id]?sessionId=...
 */
export async function handleDeleteConversation(
  request: Request,
  rawId: string,
  prismaClient?: ConversationPrismaClient
): Promise<NextResponse> {
  const idParsed = ConversationIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse(
      "Invalid conversation ID.",
      idParsed.error.issues
    );
  }

  try {
    const sessionId = resolveRequiredAgentSessionId(request);
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const repo = new PersistentConversationRepository(prisma);
    const deleted = await repo.deleteConversation(sessionId, idParsed.data);
    if (!deleted) {
      return NextResponse.json(
        {
          error: `Conversation "${idParsed.data}" was not found for this session.`,
          code: "CONVERSATION_NOT_FOUND",
        },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { deleted: true, conversationId: idParsed.data },
      { status: 200 }
    );
  } catch (error) {
    return handleCommerceError(error, "Delete Conversation API");
  }
}
