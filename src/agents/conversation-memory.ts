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
  turns: ConversationTurn[];
  lastRecommendations: RecommendationItem[];
  lastQuery: string | null;
  lastPreferences: ExtractedPreferences | null;
  lastMenu: RestaurantMenuResponse | null;
  lastOrderId: string | null;
  pendingOrderConfirmation: boolean;
  updatedAt: number;
}

const MAX_TURNS_PER_SESSION = 16;
const MAX_SESSIONS = 500;

/**
 * Session-isolated conversation memory store for multi-turn agent context.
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
