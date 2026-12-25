import { NextResponse } from "next/server";
import {
  PersistentConversationRepository,
  type ConversationPrismaClient,
} from "@/agents/conversation-memory";
import {
  extractUserIdFromSessionId,
  resolveAuthorizedActor,
} from "@/lib/auth/session-guard";
import { getPrismaClient } from "@/lib/prisma";
import type { AuthenticatedUser } from "@/lib/supabase/server";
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
import {
  getOrCreateUserProfile,
  type UserProfilePrismaClient,
} from "@/services/user-profile-service";

async function resolveConversationActor(
  request: Request,
  explicitSessionId?: string,
  prisma?: ConversationPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
) {
  const { searchParams } = new URL(request.url);
  const candidate =
    explicitSessionId ??
    searchParams.get("sessionId") ??
    request.headers.get("x-session-id") ??
    "";

  const actor = await resolveAuthorizedActor(
    request,
    candidate || undefined,
    getUser ? { getUser } : undefined
  );

  const parsed = AgentSessionIdSchema.safeParse(actor.sessionId);
  if (!parsed.success) {
    throw new CommerceServiceError(
      400,
      "INVALID_SESSION_ID",
      parsed.error.issues[0]?.message ?? "A valid sessionId is required."
    );
  }

  if (
    actor.authUser &&
    prisma &&
    "userProfile" in prisma &&
    (prisma as unknown as { userProfile?: unknown }).userProfile
  ) {
    await getOrCreateUserProfile(
      prisma as unknown as UserProfilePrismaClient,
      actor.authUser
    );
  }

  return { sessionId: parsed.data, userId: actor.userId };
}

/**
 * Handles GET /api/conversations?sessionId=...
 */
export async function handleListConversations(
  request: Request,
  prismaClient?: ConversationPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const { sessionId } = await resolveConversationActor(
      request,
      undefined,
      prisma,
      getUser
    );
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
  prismaClient?: ConversationPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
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
    const { sessionId, userId } = await resolveConversationActor(
      request,
      parsed.data.sessionId,
      prisma,
      getUser
    );
    const repo = new PersistentConversationRepository(prisma);
    const conversation = await repo.createConversation(sessionId, {
      title: parsed.data.title,
      dietPreference: parsed.data.dietPreference,
      budgetPreference: parsed.data.budgetPreference,
      allergenPreferences: parsed.data.allergenPreferences,
      userId,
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
  prismaClient?: ConversationPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const idParsed = ConversationIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse(
      "Invalid conversation ID.",
      idParsed.error.issues
    );
  }

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const { sessionId } = await resolveConversationActor(
      request,
      undefined,
      prisma,
      getUser
    );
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
  prismaClient?: ConversationPrismaClient,
  getUser?: (req: Request) => Promise<AuthenticatedUser | null>
): Promise<NextResponse> {
  const idParsed = ConversationIdSchema.safeParse(rawId);
  if (!idParsed.success) {
    return validationErrorResponse(
      "Invalid conversation ID.",
      idParsed.error.issues
    );
  }

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as ConversationPrismaClient);
    const { sessionId } = await resolveConversationActor(
      request,
      undefined,
      prisma,
      getUser
    );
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

export { extractUserIdFromSessionId };
