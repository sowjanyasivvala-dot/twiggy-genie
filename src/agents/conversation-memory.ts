import type { Prisma } from "@/generated/prisma/client";
import type {
  AgentActionResult,
  AgentErrorInfo,
  ConversationDetailView,
  ConversationMessageView,
  ConversationSummaryView,
} from "@/types/agent";
import type { RestaurantMenuResponse } from "@/types/commerce";
import type {
  ExtractedPreferences,
  RecommendationItem,
} from "@/types/recommendation";

export interface ConversationTurn {
  role: "user" | "model";
  text: string;
}

export interface AgentSessionState {
  sessionId: string;
  conversationId: string;
  title: string;
  dietPreference: string | null;
  budgetPreference: number | null;
  allergenPreferences: string[];
  turns: ConversationTurn[];
  lastRecommendations: RecommendationItem[];
  lastQuery: string | null;
  lastPreferences: ExtractedPreferences | null;
  lastMenu: RestaurantMenuResponse | null;
  lastOrderId: string | null;
  pendingOrderConfirmation: boolean;
  updatedAt: number;
}

export interface PersistedMessageMetadata {
  detectedIntent?: string;
  requestedAction?: string | null;
  recommendations?: RecommendationItem[];
  actionResult?: AgentActionResult | null;
  requiresConfirmation?: boolean;
  error?: AgentErrorInfo | null;
}

export interface ConversationPrismaRow {
  id: string;
  session_id: string;
  user_id?: string | null;
  title: string;
  diet_preference: string | null;
  budget_preference: number | null;
  allergen_preferences: string[];
  last_query: string | null;
  last_preferences: unknown;
  last_recommendations: unknown;
  last_menu: unknown;
  last_order_id: string | null;
  pending_order_confirmation: boolean;
  created_at: Date;
  updated_at: Date;
  messages?: ConversationMessagePrismaRow[];
  _count?: {
    messages: number;
  };
}

export interface ConversationMessagePrismaRow {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  metadata: unknown;
  created_at: Date;
}

export interface ConversationPrismaClient {
  conversation: {
    findMany: (args: {
      where: { session_id: string };
      orderBy: { updated_at: "desc" };
      take?: number;
      include?: { _count: { select: { messages: true } } };
    }) => Promise<ConversationPrismaRow[]>;
    findFirst: (args: {
      where: { id?: string; session_id: string };
      orderBy?: { updated_at: "desc" };
      include?: {
        messages: { orderBy: { created_at: "asc" } };
        _count?: { select: { messages: true } };
      };
    }) => Promise<ConversationPrismaRow | null>;
    create: (args: {
      data: {
        session_id: string;
        user_id?: string | null;
        title: string;
        diet_preference?: string | null;
        budget_preference?: number | null;
        allergen_preferences?: string[];
      };
      include?: { _count: { select: { messages: true } } };
    }) => Promise<ConversationPrismaRow>;
    update: (args: {
      where: { id: string };
      data: Record<string, unknown>;
    }) => Promise<ConversationPrismaRow>;
    deleteMany: (args: {
      where: { id: string; session_id: string };
    }) => Promise<{ count: number }>;
  };
  conversationMessage: {
    create: (args: {
      data: {
        conversation_id: string;
        role: string;
        content: string;
        metadata?: Prisma.InputJsonValue;
      };
    }) => Promise<ConversationMessagePrismaRow>;
  };
}

export const MAX_TURNS_PER_SESSION = 16;
const MAX_SESSIONS = 500;
const MAX_STORED_RECOMMENDATIONS = 8;

export function deriveConversationTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Conversation";
  return cleaned.length <= 56 ? cleaned : `${cleaned.slice(0, 53)}...`;
}

/**
 * In-memory conversation store (used by deterministic tests and offline evals).
 */
export class ConversationMemoryStore {
  private readonly sessions = new Map<string, AgentSessionState>();

  getOrCreate(sessionId: string): AgentSessionState {
    const existing = this.sessions.get(sessionId);
    if (existing) {
      existing.updatedAt = Date.now();
      return existing;
    }

    if (this.sessions.size >= MAX_SESSIONS) {
      this.evictOldestSession();
    }

    const created: AgentSessionState = {
      sessionId,
      conversationId: sessionId,
      title: "New Conversation",
      dietPreference: null,
      budgetPreference: null,
      allergenPreferences: [],
      turns: [],
      lastRecommendations: [],
      lastQuery: null,
      lastPreferences: null,
      lastMenu: null,
      lastOrderId: null,
      pendingOrderConfirmation: false,
      updatedAt: Date.now(),
    };
    this.sessions.set(sessionId, created);
    return created;
  }

  get(sessionId: string): AgentSessionState | null {
    return this.sessions.get(sessionId) ?? null;
  }

  appendTurn(sessionId: string, role: "user" | "model", text: string): void {
    const session = this.getOrCreate(sessionId);
    session.turns.push({ role, text: text.slice(0, 1200) });
    if (session.turns.length > MAX_TURNS_PER_SESSION) {
      session.turns = session.turns.slice(-MAX_TURNS_PER_SESSION);
    }
    session.updatedAt = Date.now();
  }

  clear(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  private evictOldestSession(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [key, value] of this.sessions.entries()) {
      if (value.updatedAt < oldestTime) {
        oldestTime = value.updatedAt;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.sessions.delete(oldestKey);
    }
  }
}

const globalForMemory = globalThis as unknown as {
  twiggyAgentMemory: ConversationMemoryStore | undefined;
};

export function getAgentMemoryStore(): ConversationMemoryStore {
  if (!globalForMemory.twiggyAgentMemory) {
    globalForMemory.twiggyAgentMemory = new ConversationMemoryStore();
  }
  return globalForMemory.twiggyAgentMemory;
}

export function hasConversationPersistence(
  prisma: unknown
): prisma is ConversationPrismaClient {
  return (
    typeof prisma === "object" &&
    prisma !== null &&
    "conversation" in prisma &&
    "conversationMessage" in prisma &&
    typeof (prisma as ConversationPrismaClient).conversation?.findFirst ===
      "function"
  );
}

function toSummaryView(row: ConversationPrismaRow): ConversationSummaryView {
  return {
    id: row.id,
    sessionId: row.session_id,
    title: row.title,
    dietPreference: row.diet_preference,
    budgetPreference: row.budget_preference,
    allergenPreferences: row.allergen_preferences,
    messageCount: row._count?.messages ?? row.messages?.length ?? 0,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function toMessageView(
  msg: ConversationMessagePrismaRow
): ConversationMessageView {
  return {
    id: msg.id,
    role: msg.role === "user" ? "user" : "assistant",
    content: msg.content,
    metadata:
      msg.metadata && typeof msg.metadata === "object"
        ? (msg.metadata as ConversationMessageView["metadata"])
        : null,
    createdAt: msg.created_at.toISOString(),
  };
}

function toSessionState(row: ConversationPrismaRow): AgentSessionState {
  const recentMessages = (row.messages ?? []).slice(-MAX_TURNS_PER_SESSION);
  const turns: ConversationTurn[] = recentMessages.map((m) => ({
    role: m.role === "user" ? "user" : "model",
    text: m.content.slice(0, 1200),
  }));

  const recs = Array.isArray(row.last_recommendations)
    ? (row.last_recommendations as RecommendationItem[])
    : [];

  return {
    sessionId: row.session_id,
    conversationId: row.id,
    title: row.title,
    dietPreference: row.diet_preference,
    budgetPreference: row.budget_preference,
    allergenPreferences: row.allergen_preferences ?? [],
    turns,
    lastRecommendations: recs,
    lastQuery: row.last_query,
    lastPreferences:
      row.last_preferences && typeof row.last_preferences === "object"
        ? (row.last_preferences as ExtractedPreferences)
        : null,
    lastMenu:
      row.last_menu && typeof row.last_menu === "object"
        ? (row.last_menu as RestaurantMenuResponse)
        : null,
    lastOrderId: row.last_order_id,
    pendingOrderConfirmation: row.pending_order_confirmation,
    updatedAt: row.updated_at.getTime(),
  };
}

/**
 * PostgreSQL-backed conversation repository for persistent multi-turn state,
 * preferences, and message history across server restarts and page reloads.
 */
export class PersistentConversationRepository {
  constructor(private readonly prisma: ConversationPrismaClient) {}

  async listConversations(
    sessionId: string
  ): Promise<ConversationSummaryView[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { session_id: sessionId },
      orderBy: { updated_at: "desc" },
      take: 30,
      include: { _count: { select: { messages: true } } },
    });
    return rows.map(toSummaryView);
  }

  async createConversation(
    sessionId: string,
    options?: {
      title?: string;
      dietPreference?: string | null;
      budgetPreference?: number | null;
      allergenPreferences?: string[];
      userId?: string | null;
    }
  ): Promise<ConversationSummaryView> {
    const row = await this.prisma.conversation.create({
      data: {
        session_id: sessionId,
        ...(options?.userId ? { user_id: options.userId } : {}),
        title: options?.title?.trim() || "New Conversation",
        diet_preference: options?.dietPreference ?? null,
        budget_preference: options?.budgetPreference ?? null,
        allergen_preferences: options?.allergenPreferences ?? [],
      },
      include: { _count: { select: { messages: true } } },
    });
    return toSummaryView(row);
  }

  async getConversationDetail(
    sessionId: string,
    conversationId: string
  ): Promise<ConversationDetailView | null> {
    const row = await this.prisma.conversation.findFirst({
      where: { id: conversationId, session_id: sessionId },
      include: {
        messages: { orderBy: { created_at: "asc" } },
        _count: { select: { messages: true } },
      },
    });
    if (!row) return null;
    return {
      ...toSummaryView(row),
      messages: (row.messages ?? []).map(toMessageView),
    };
  }

  async deleteConversation(
    sessionId: string,
    conversationId: string
  ): Promise<boolean> {
    const result = await this.prisma.conversation.deleteMany({
      where: { id: conversationId, session_id: sessionId },
    });
    return result.count > 0;
  }

  async loadOrCreateSessionState(
    sessionId: string,
    conversationId?: string,
    userId?: string | null
  ): Promise<AgentSessionState> {
    if (conversationId) {
      const target = await this.prisma.conversation.findFirst({
        where: { id: conversationId, session_id: sessionId },
        include: { messages: { orderBy: { created_at: "asc" } } },
      });
      if (target) {
        return toSessionState(target);
      }
    } else {
      const latest = await this.prisma.conversation.findFirst({
        where: { session_id: sessionId },
        orderBy: { updated_at: "desc" },
        include: { messages: { orderBy: { created_at: "asc" } } },
      });
      if (latest) {
        return toSessionState(latest);
      }
    }

    const created = await this.prisma.conversation.create({
      data: {
        session_id: sessionId,
        ...(userId ? { user_id: userId } : {}),
        title: "New Conversation",
      },
    });
    return toSessionState(created);
  }

  async persistTurn(params: {
    session: AgentSessionState;
    userMessage: string;
    assistantMessage: string;
    assistantMetadata: PersistedMessageMetadata;
    profile?: {
      diet?: string;
      maxBudget?: number;
      allergens?: string[];
    };
  }): Promise<void> {
    const { session, userMessage, assistantMessage, assistantMetadata, profile } =
      params;

    await this.prisma.conversationMessage.create({
      data: {
        conversation_id: session.conversationId,
        role: "user",
        content: userMessage,
      },
    });

    await this.prisma.conversationMessage.create({
      data: {
        conversation_id: session.conversationId,
        role: "assistant",
        content: assistantMessage,
        metadata: assistantMetadata as unknown as Prisma.InputJsonValue,
      },
    });

    const nextTitle =
      session.title === "New Conversation"
        ? deriveConversationTitle(userMessage)
        : session.title;
    session.title = nextTitle;

    const dietPreference =
      profile?.diet ??
      (session.lastPreferences?.jainFriendly
        ? "jain"
        : session.lastPreferences?.vegType ?? session.dietPreference);
    const budgetPreference =
      profile?.maxBudget ??
      session.lastPreferences?.maxBudget ??
      session.budgetPreference;
    const allergenPreferences =
      profile?.allergens && profile.allergens.length > 0
        ? profile.allergens
        : session.lastPreferences?.excludedAllergens &&
            session.lastPreferences.excludedAllergens.length > 0
          ? session.lastPreferences.excludedAllergens
          : session.allergenPreferences;

    session.dietPreference = dietPreference ?? null;
    session.budgetPreference = budgetPreference ?? null;
    session.allergenPreferences = allergenPreferences;

    await this.prisma.conversation.update({
      where: { id: session.conversationId },
      data: {
        title: nextTitle,
        diet_preference: session.dietPreference,
        budget_preference: session.budgetPreference,
        allergen_preferences: session.allergenPreferences,
        last_query: session.lastQuery,
        last_preferences: (session.lastPreferences ??
          null) as unknown as Prisma.InputJsonValue,
        last_recommendations: session.lastRecommendations.slice(
          0,
          MAX_STORED_RECOMMENDATIONS
        ) as unknown as Prisma.InputJsonValue,
        last_menu: (session.lastMenu
          ? {
              ...session.lastMenu,
              dishes: session.lastMenu.dishes.slice(0, 20),
            }
          : null) as unknown as Prisma.InputJsonValue,
        last_order_id: session.lastOrderId,
        pending_order_confirmation: session.pendingOrderConfirmation,
      },
    });
  }
}
