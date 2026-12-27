"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Loader2,
  MapPin,
  MessageSquare,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/commerce/CartProvider";
import {
  FoodPhoto,
  QuantityStepper,
  RatingBadge,
  VegIndicator,
  uiClasses,
} from "@/components/ui/DesignSystem";
import type {
  AgentChatResponse,
  ConversationDetailView,
  ConversationSummaryView,
} from "@/types/agent";

const ACTIVE_CONVERSATION_STORAGE_KEY = "twiggy_genie_active_conversation_v1";

const SUGGESTED_PROMPTS = [
  "Suggest spicy vegetarian food in Hyderabad.",
  "Show me biryani under ₹250.",
  "Find affordable breakfast in Bengaluru.",
  "Show my cart.",
] as const;

const DIET_OPTIONS = [
  { value: "", label: "Any Diet" },
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "egg", label: "Eggetarian" },
  { value: "nonveg", label: "Non-veg" },
] as const;

const ALLERGEN_OPTIONS = ["peanut", "dairy", "gluten", "shellfish"] as const;

interface ChatMessageEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
  isError?: boolean;
}

const WELCOME_MESSAGE: ChatMessageEntry = {
  id: "welcome",
  role: "assistant",
  text: "Hi! I am Twiggy Genie. Tell me what you are craving, set your dietary or budget preferences above, or ask me to manage your cart and place an order.",
};

function mapDetailToMessages(
  detail: ConversationDetailView
): ChatMessageEntry[] {
  if (detail.messages.length === 0) {
    return [WELCOME_MESSAGE];
  }
  return detail.messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.content,
    isError: Boolean(m.metadata?.error),
    response:
      m.role === "assistant" && m.metadata
        ? {
            sessionId: detail.sessionId,
            conversationId: detail.id,
            assistantMessage: m.content,
            detectedIntent: m.metadata.detectedIntent ?? "general_food_assistance",
            recommendations: m.metadata.recommendations ?? [],
            requestedAction: m.metadata.requestedAction ?? null,
            actionResult: m.metadata.actionResult ?? null,
            requiresConfirmation: Boolean(m.metadata.requiresConfirmation),
            error: m.metadata.error ?? null,
          }
        : undefined,
  }));
}

export function AgentChat({ initialQuery = "" }: { initialQuery?: string }) {
  const { user, loadingAuth } = useOptionalAuth();
  const {
    sessionId,
    addToCart,
    updateQuantity,
    getDishQuantity,
    mutatingDishId,
    syncCart,
    syncOrder,
  } = useCart();

  const cleanInitial = initialQuery.trim();
  const [messages, setMessages] = useState<ChatMessageEntry[]>(() =>
    cleanInitial
      ? [
          WELCOME_MESSAGE,
          { id: "user_init", role: "user", text: cleanInitial },
        ]
      : [WELCOME_MESSAGE]
  );
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(() => Boolean(cleanInitial));
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [conversations, setConversations] = useState<ConversationSummaryView[]>(
    []
  );
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const [diet, setDiet] = useState<"" | "veg" | "egg" | "nonveg" | "jain">("");
  const [maxBudget, setMaxBudget] = useState<string>("");
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>([]);

  const nextIdRef = useRef(1);
  const autoSentRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  function createEntryId(prefix: string): string {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    return `${prefix}_${id}`;
  }

  function buildProfilePayload() {
    const parsedBudget = Number(maxBudget);
    const hasBudget =
      maxBudget.trim() !== "" &&
      Number.isInteger(parsedBudget) &&
      parsedBudget > 0;

    if (!diet && excludedAllergens.length === 0 && !hasBudget) {
      return undefined;
    }

    return {
      ...(diet ? { diet } : {}),
      ...(excludedAllergens.length > 0 ? { allergens: excludedAllergens } : {}),
      ...(hasBudget ? { maxBudget: parsedBudget } : {}),
    };
  }

  const fetchHistoryList = useCallback(async (activeSessionId: string) => {
    try {
      const response = await fetch(
        `/api/conversations?sessionId=${encodeURIComponent(activeSessionId)}`,
        { cache: "no-store" }
      );
      if (!response.ok) return [];
      const data = (await response.json()) as {
        conversations?: ConversationSummaryView[];
      };
      const list = data.conversations ?? [];
      setConversations(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const loadConversation = useCallback(
    async (activeSessionId: string, conversationId: string) => {
      try {
        const response = await fetch(
          `/api/conversations/${encodeURIComponent(conversationId)}?sessionId=${encodeURIComponent(activeSessionId)}`,
          { cache: "no-store" }
        );
        if (!response.ok) return false;
        const data = (await response.json()) as {
          conversation?: ConversationDetailView;
        };
        if (!data.conversation) return false;

        setActiveConversationId(data.conversation.id);
        window.localStorage.setItem(
          ACTIVE_CONVERSATION_STORAGE_KEY,
          data.conversation.id
        );
        setMessages(mapDetailToMessages(data.conversation));
        if (
          data.conversation.dietPreference &&
          ["veg", "egg", "nonveg", "jain"].includes(
            data.conversation.dietPreference
          )
        ) {
          setDiet(
            data.conversation.dietPreference as "veg" | "egg" | "nonveg" | "jain"
          );
        } else {
          setDiet("");
        }
        setMaxBudget(
          data.conversation.budgetPreference
            ? String(data.conversation.budgetPreference)
            : ""
        );
        setExcludedAllergens(data.conversation.allergenPreferences ?? []);
        setErrorBanner(null);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;

    async function hydrateHistory() {
      setLoadingHistory(true);
      try {
        const list = await fetchHistoryList(sessionId);
        if (cancelled) return;

        if (!cleanInitial && list.length > 0) {
          const savedId = window.localStorage.getItem(
            ACTIVE_CONVERSATION_STORAGE_KEY
          );
          const targetId =
            savedId && list.some((c) => c.id === savedId)
              ? savedId
              : list[0].id;
          await loadConversation(sessionId, targetId);
        }
      } finally {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      }
    }

    void hydrateHistory();
    return () => {
      cancelled = true;
    };
  }, [sessionId, cleanInitial, fetchHistoryList, loadConversation]);

  useEffect(() => {
    if (!cleanInitial || !sessionId || autoSentRef.current) {
      return;
    }
    autoSentRef.current = true;
    let cancelled = false;

    async function runInitialPrompt() {
      try {
        const createRes = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        const createdData = createRes.ok
          ? ((await createRes.json()) as {
              conversation?: ConversationSummaryView;
            })
          : {};
        const newConvId = createdData.conversation?.id;

        const response = await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            ...(newConvId ? { conversationId: newConvId } : {}),
            message: cleanInitial,
          }),
        });
        const data = (await response.json()) as
          | AgentChatResponse
          | { error?: string };

        if (cancelled) return;
        if (!("assistantMessage" in data)) {
          const errMsg =
            "error" in data && typeof data.error === "string"
              ? data.error
              : "Unable to reach Twiggy Genie right now.";
          setErrorBanner(errMsg);
          setMessages((prev) => [
            ...prev,
            {
              id: "err_init",
              role: "assistant",
              text: errMsg,
              isError: true,
            },
          ]);
          return;
        }

        if (data.conversationId) {
          setActiveConversationId(data.conversationId);
          window.localStorage.setItem(
            ACTIVE_CONVERSATION_STORAGE_KEY,
            data.conversationId
          );
        }
        if (data.actionResult?.cart) syncCart(data.actionResult.cart);
        if (
          data.actionResult?.order &&
          data.requestedAction === "place_order"
        ) {
          syncOrder(data.actionResult.order);
        }
        if (!response.ok && data.error) {
          setErrorBanner(data.error.message);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: "bot_init",
            role: "assistant",
            text: data.assistantMessage,
            response: data,
            isError: Boolean(data.error),
          },
        ]);
        void fetchHistoryList(sessionId);
      } catch {
        if (!cancelled) {
          const msg =
            "Network error while contacting Twiggy Genie. Please try again.";
          setErrorBanner(msg);
          setMessages((prev) => [
            ...prev,
            { id: "net_init", role: "assistant", text: msg, isError: true },
          ]);
        }
      } finally {
        if (!cancelled) {
          setSending(false);
        }
      }
    }

    void runInitialPrompt();
    return () => {
      cancelled = true;
    };
  }, [cleanInitial, sessionId, syncCart, syncOrder, fetchHistoryList]);

  async function sendMessage(text: string, confirmOrder = false) {
    const trimmed = text.trim();
    if (!trimmed || sending || !sessionId) {
      return;
    }

    const userEntry: ChatMessageEntry = {
      id: createEntryId("user"),
      role: "user",
      text: trimmed,
    };

    setMessages((prev) => [...prev, userEntry]);
    if (!confirmOrder) {
      setInput("");
    }
    setSending(true);
    setErrorBanner(null);

    try {
      const profile = buildProfilePayload();
      const response = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          ...(activeConversationId
            ? { conversationId: activeConversationId }
            : {}),
          message: trimmed,
          ...(confirmOrder ? { confirmOrder: true } : {}),
          ...(profile ? { profile } : {}),
        }),
      });

      const data = (await response.json()) as
        | AgentChatResponse
        | { error?: string };

      if (!("assistantMessage" in data)) {
        const errMsg =
          "error" in data && typeof data.error === "string"
            ? data.error
            : "Unable to reach Twiggy Genie right now.";
        setErrorBanner(errMsg);
        setMessages((prev) => [
          ...prev,
          {
            id: createEntryId("err"),
            role: "assistant",
            text: errMsg,
            isError: true,
          },
        ]);
        return;
      }

      if (data.conversationId) {
        setActiveConversationId(data.conversationId);
        window.localStorage.setItem(
          ACTIVE_CONVERSATION_STORAGE_KEY,
          data.conversationId
        );
      }

      if (data.actionResult?.cart) {
        syncCart(data.actionResult.cart);
      }
      if (data.actionResult?.order && data.requestedAction === "place_order") {
        syncOrder(data.actionResult.order);
      }

      if (!response.ok && data.error) {
        setErrorBanner(data.error.message);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: createEntryId("bot"),
          role: "assistant",
          text: data.assistantMessage,
          response: data,
          isError: Boolean(data.error),
        },
      ]);
      void fetchHistoryList(sessionId);
    } catch {
      const networkError =
        "Network error while contacting Twiggy Genie. Please try again.";
      setErrorBanner(networkError);
      setMessages((prev) => [
        ...prev,
        {
          id: createEntryId("net"),
          role: "assistant",
          text: networkError,
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  async function handleNewConversation() {
    if (!sessionId || sending) return;
    setErrorBanner(null);
    setInput("");
    setMessages([WELCOME_MESSAGE]);

    try {
      const response = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          conversation?: ConversationSummaryView;
        };
        if (data.conversation) {
          setActiveConversationId(data.conversation.id);
          window.localStorage.setItem(
            ACTIVE_CONVERSATION_STORAGE_KEY,
            data.conversation.id
          );
          setConversations((prev) => [data.conversation!, ...prev]);
        }
      } else {
        setActiveConversationId(null);
        window.localStorage.removeItem(ACTIVE_CONVERSATION_STORAGE_KEY);
      }
    } catch {
      setActiveConversationId(null);
      window.localStorage.removeItem(ACTIVE_CONVERSATION_STORAGE_KEY);
    }
    setMobileHistoryOpen(false);
  }

  async function handleDeleteConversation(conversationId: string) {
    if (!sessionId) return;
    try {
      const response = await fetch(
        `/api/conversations/${encodeURIComponent(conversationId)}?sessionId=${encodeURIComponent(sessionId)}`,
        { method: "DELETE" }
      );
      if (!response.ok) return;

      const remaining = conversations.filter((c) => c.id !== conversationId);
      setConversations(remaining);

      if (activeConversationId === conversationId) {
        if (remaining.length > 0) {
          await loadConversation(sessionId, remaining[0].id);
        } else {
          setActiveConversationId(null);
          window.localStorage.removeItem(ACTIVE_CONVERSATION_STORAGE_KEY);
          setMessages([WELCOME_MESSAGE]);
        }
      }
    } catch {
      setErrorBanner("Could not delete conversation right now.");
    }
  }

  function toggleAllergen(allergen: string) {
    setExcludedAllergens((prev) =>
      prev.includes(allergen)
        ? prev.filter((item) => item !== allergen)
        : [...prev, allergen]
    );
  }

  function renderHistoryList() {
    if (loadingHistory) {
      return (
        <div className="space-y-2 p-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-xl bg-[#f5ede3] dark:bg-[#231c18]"
            />
          ))}
        </div>
      );
    }

    if (conversations.length === 0) {
      return (
        <div className="p-5 text-center text-xs text-[#7a6d66] dark:text-[#9e9189]">
          <MessageSquare className="mx-auto h-6 w-6 text-[#b8aaa0] dark:text-[#5c4e47]" />
          <p className="mt-2 font-bold text-[#231a16] dark:text-[#faf5ef]">
            No saved conversations yet
          </p>
          <p className="mt-1 text-[11px]">
            Send a message to save your chat history automatically.
          </p>
        </div>
      );
    }

    return (
      <ul className="space-y-1.5 p-2.5">
        {conversations.map((conv) => {
          const isActive = conv.id === activeConversationId;
          return (
            <li
              key={conv.id}
              className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                isActive
                  ? "border-[#f8b08b] bg-[#fff2ea] text-[#231a16] dark:border-[#ea4c16]/60 dark:bg-[#2c1a12] dark:text-[#faf5ef]"
                  : "border-transparent bg-transparent text-[#5c4e47] hover:bg-[#fcf5ed] dark:text-[#d4c8c0] dark:hover:bg-[#231c18]"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  void loadConversation(sessionId, conv.id);
                  setMobileHistoryOpen(false);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate font-bold">{conv.title}</p>
                <p className="mt-0.5 text-[10px] font-medium text-[#7a6d66] dark:text-[#9e9189]">
                  {conv.messageCount} msgs
                  {conv.dietPreference ? ` · ${conv.dietPreference}` : ""}
                  {conv.budgetPreference ? ` · ≤₹${conv.budgetPreference}` : ""}
                </p>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteConversation(conv.id)}
                aria-label={`Delete conversation ${conv.title}`}
                className="rounded-lg p-1 text-[#8b7e76] transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section
      aria-label="Twiggy Genie AI Chat Assistant"
      className="grid items-start gap-5 md:grid-cols-[248px_minmax(0,1fr)]"
    >
      {/* Desktop Conversation History Sidebar */}
      <aside
        aria-label="Conversation history"
        className={`hidden overflow-hidden md:block ${uiClasses.cardSurface}`}
      >
        <div className="flex items-center justify-between border-b border-[#f2eae1] px-4 py-3.5 dark:border-[#2e2621]">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            <History className="h-4 w-4 text-[#ea4c16]" />
            <span>History</span>
          </div>
          <button
            type="button"
            onClick={() => void handleNewConversation()}
            disabled={sending || !sessionId}
            aria-label="Start new conversation"
            className="rounded-lg border border-[#e3d9cf] bg-[#fcf8f3] px-2.5 py-1 text-[11px] font-bold text-[#4c3e37] transition-colors hover:border-[#f8b08b] hover:text-[#c93809] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
          >
            + New
          </button>
        </div>
        <div className="max-h-[560px] overflow-y-auto">
          {renderHistoryList()}
        </div>
      </aside>

      {/* Mobile History Drawer */}
      {mobileHistoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversation history drawer"
          className="fixed inset-0 z-50 flex bg-[#231a16]/50 backdrop-blur-[2px] md:hidden"
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="flex h-full w-72 flex-col bg-white shadow-2xl dark:bg-[#1b1613]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#ebe2d8] px-4 py-3.5 dark:border-[#2e2621]">
              <span className="text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                Conversations
              </span>
              <button
                type="button"
                aria-label="Close history drawer"
                onClick={() => setMobileHistoryOpen(false)}
                className="rounded-lg p-1 text-[#7a6d66] hover:bg-[#fcf5ed] dark:hover:bg-[#231c18]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderHistoryList()}</div>
          </div>
        </div>
      )}

      <div className={`overflow-hidden ${uiClasses.cardSurface}`}>
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2eae1] bg-gradient-to-r from-[#fff2e0] via-[#fff8f0] to-white px-5 py-4 dark:border-[#2e2621] dark:from-[#261b14] dark:to-[#1b1613]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ea4c16] text-white shadow-xs">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                Twiggy Genie Assistant
              </h2>
              <p className="text-xs font-medium text-[#6f6159] dark:text-[#a6988f]">
                Gemini AI &middot; Guardrailed MCP tools &middot; Persistent
                memory
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className={`${uiClasses.secondaryBtn} px-3 py-1.5 md:hidden`}
            >
              <History className="h-3.5 w-3.5" />
              History
            </button>

            <span className="hidden items-center gap-1 rounded-full border border-[#ffd4bc] bg-[#fff2ea] px-3 py-1 text-[11px] font-bold text-[#c93809] sm:inline-flex dark:border-[#4b3120] dark:bg-[#2c1a12] dark:text-[#ff9c73]">
              <Sparkles className="h-3 w-3" />
              PostgreSQL Memory
            </span>

            <button
              type="button"
              onClick={() => void handleNewConversation()}
              disabled={sending || !sessionId}
              className={`${uiClasses.secondaryBtn} px-3 py-1.5`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Conversation
            </button>
          </div>
        </div>

        {/* Dietary & Budget Controls */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f2eae1] bg-[#fcf8f3] px-5 py-3 text-xs dark:border-[#2e2621] dark:bg-[#14100e]">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="agent-diet-select"
              className="font-bold text-[#4c3e37] dark:text-[#d4c8c0]"
            >
              Diet:
            </label>
            <select
              id="agent-diet-select"
              value={diet}
              onChange={(e) =>
                setDiet(
                  e.target.value as "" | "veg" | "egg" | "nonveg" | "jain"
                )
              }
              className="rounded-lg border border-[#dcd2c8] bg-white px-2.5 py-1 text-xs font-medium text-[#231a16] focus:border-[#ea4c16] focus:outline-none dark:border-[#342a24] dark:bg-[#1b1613] dark:text-[#faf5ef]"
            >
              {DIET_OPTIONS.map((opt) => (
                <option key={opt.value || "any"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="agent-budget-input"
              className="font-bold text-[#4c3e37] dark:text-[#d4c8c0]"
            >
              Max ₹:
            </label>
            <input
              id="agent-budget-input"
              type="number"
              min={50}
              max={10000}
              step={10}
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
              placeholder="e.g. 250"
              className="w-24 rounded-lg border border-[#dcd2c8] bg-white px-2.5 py-1 text-xs font-medium text-[#231a16] focus:border-[#ea4c16] focus:outline-none dark:border-[#342a24] dark:bg-[#1b1613] dark:text-[#faf5ef]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[#4c3e37] dark:text-[#d4c8c0]">
              Avoid:
            </span>
            {ALLERGEN_OPTIONS.map((allergen) => {
              const active = excludedAllergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize transition-colors ${
                    active
                      ? "border-[#ea4c16] bg-[#ea4c16] text-white"
                      : "border-[#e3d9cf] bg-white text-[#5c4e47] hover:border-[#f8b08b] dark:border-[#342a24] dark:bg-[#1b1613] dark:text-[#d4c8c0]"
                  }`}
                >
                  {allergen}
                </button>
              );
            })}
          </div>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Messages */}
        <div className="max-h-[540px] space-y-4 overflow-y-auto bg-[#fcf8f3]/55 p-5 dark:bg-[#14100e]/60">
          {messages.map((entry) => {
            const isUser = entry.role === "user";
            const resp = entry.response;
            const restaurants = resp?.actionResult?.restaurants ?? [];

            return (
              <div
                key={entry.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff2ea] text-[#ea4c16] ring-1 ring-[#ffd4bc] dark:bg-[#2c1a12] dark:ring-[#4b3120]">
                    <Bot className="h-4 w-4" />
                  </span>
                )}

                <div
                  className={`max-w-[88%] space-y-3 ${isUser ? "items-end text-right" : ""}`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
                      isUser
                        ? "bg-[#ea4c16] font-medium text-white"
                        : entry.isError
                          ? "border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
                          : "border border-[#ebe2d8] bg-white text-[#231a16] dark:border-[#2e2621] dark:bg-[#1b1613] dark:text-[#faf5ef]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{entry.text}</p>
                  </div>

                  {resp?.actionResult?.status === "ok" &&
                    resp.actionResult.cart &&
                    resp.requestedAction !== "place_order" && (
                      <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                        <ShoppingBag className="h-3.5 w-3.5 text-emerald-700" />
                        <span>
                          Cart updated: {resp.actionResult.cart.itemCount}{" "}
                          {resp.actionResult.cart.itemCount === 1
                            ? "item"
                            : "items"}{" "}
                          &middot; ₹{resp.actionResult.cart.total}
                        </span>
                      </div>
                    )}

                  {resp?.requiresConfirmation &&
                    resp.actionResult?.orderPreview && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
                        <p className="font-extrabold">
                          Confirm Your Order (₹
                          {resp.actionResult.orderPreview.total})
                        </p>
                        <ul className="mt-2 space-y-1">
                          {resp.actionResult.orderPreview.items.map((item) => (
                            <li
                              key={item.dishId}
                              className="flex items-center justify-between gap-2"
                            >
                              <span>
                                {item.quantity} × {item.dishName} (
                                {item.restaurantName})
                              </span>
                              <span className="font-bold">
                                ₹{item.lineTotal}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() =>
                            void sendMessage("Yes, confirm my order.", true)
                          }
                          className={`${uiClasses.primaryBtn} mt-3`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm &amp; Place Order
                        </button>
                      </div>
                    )}

                  {resp?.actionResult?.order && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold">
                          Order {resp.actionResult.order.id}
                        </span>
                        <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-800">
                          {resp.actionResult.order.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-1">
                        Total: ₹{resp.actionResult.order.total} &middot;
                        Simulated ETA:{" "}
                        {resp.actionResult.order.estimatedEtaMinutes} mins
                      </p>
                      <Link
                        href={`/orders/${encodeURIComponent(resp.actionResult.order.id)}`}
                        className="mt-2 inline-block font-bold text-emerald-800 underline dark:text-emerald-300"
                      >
                        View Order Timeline &rarr;
                      </Link>
                    </div>
                  )}

                  {/* Restaurant Recommendation Cards */}
                  {restaurants.length > 0 && (
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {restaurants.slice(0, 4).map((restaurant) => {
                        const restHref = `/restaurants/${encodeURIComponent(restaurant.id)}`;
                        const targetHref =
                          !loadingAuth && !user
                            ? `/login?next=${encodeURIComponent(restHref)}`
                            : restHref;
                        return (
                          <Link
                            key={restaurant.id}
                            href={targetHref}
                            className={`group flex items-center gap-3 p-3 ${uiClasses.cardInteractive}`}
                          >
                            <FoodPhoto
                              restaurantId={restaurant.id}
                              cuisine={restaurant.cuisine}
                              city={restaurant.city}
                              className="h-16 w-16 shrink-0 rounded-xl"
                            />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#ea4c16]">
                                <Store className="h-3 w-3" />
                                {restaurant.cuisine}
                              </span>
                              <RatingBadge rating={restaurant.rating} />
                            </div>
                            <h3 className="mt-1 truncate text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                              {restaurant.name}
                            </h3>
                            <p className="text-[11px] font-medium text-[#7a6d66] dark:text-[#9e9189]">
                              {restaurant.city} &middot;{" "}
                              {restaurant.is_open ? "Open" : "Closed"}
                            </p>
                          </div>
                        </Link>
                        );
                      })}
                    </div>
                  )}

                  {/* Dish Recommendation Cards */}
                  {resp && resp.recommendations.length > 0 && (
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {resp.recommendations.slice(0, 6).map((item) => {
                        const qty = getDishQuantity(item.dish.id);
                        const isBusy = mutatingDishId === item.dish.id;
                        const restHref = `/restaurants/${encodeURIComponent(item.restaurant.id)}`;
                        const targetHref =
                          !loadingAuth && !user
                            ? `/login?next=${encodeURIComponent(restHref)}`
                            : restHref;

                        return (
                          <article
                            key={item.dish.id}
                            className={`group flex flex-col justify-between p-3.5 ${uiClasses.cardInteractive}`}
                          >
                            <div className="flex items-start gap-3">
                              <FoodPhoto
                                dishId={item.dish.id}
                                dishName={item.dish.name}
                                cuisine={item.restaurant.cuisine}
                                city={item.restaurant.city}
                                className="h-16 w-16 shrink-0 rounded-xl"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <VegIndicator
                                      vegType={item.dish.veg_type}
                                    />
                                    <h3 className="mt-1 truncate text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                                      #{item.rank} {item.dish.name}
                                    </h3>
                                    <Link
                                      href={targetHref}
                                      className="block truncate text-[11px] font-medium text-[#7a6d66] hover:text-[#ea4c16] dark:text-[#9e9189]"
                                    >
                                      {item.restaurant.name}
                                    </Link>
                                  </div>
                                  <span className="shrink-0 text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                                    ₹{item.dish.price}
                                  </span>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#7a6d66] dark:text-[#9e9189]">
                                  <span className="inline-flex items-center gap-0.5">
                                    <MapPin className="h-3 w-3 text-[#ea4c16]" />
                                    {item.restaurant.city}
                                  </span>
                                  <RatingBadge rating={item.dish.rating} />
                                  <span className="inline-flex items-center gap-0.5">
                                    <Flame className="h-3 w-3 text-[#ea4c16]" />
                                    {item.dish.spice_level}/5
                                  </span>
                                  <span className="inline-flex items-center gap-0.5">
                                    <Clock className="h-3 w-3" />
                                    {item.dish.prep_minutes}m
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 flex justify-end border-t border-[#f2eae1] pt-2.5 dark:border-[#2e2621]">
                              <QuantityStepper
                                compact
                                itemName={item.dish.name}
                                quantity={qty}
                                busy={isBusy}
                                disabledAdd={!item.restaurant.is_open}
                                onAdd={() =>
                                  void addToCart(item.dish.id, 1, {
                                    dishName: item.dish.name,
                                  })
                                }
                                onChangeQuantity={(n) =>
                                  void updateQuantity(
                                    item.dish.id,
                                    n,
                                    item.dish.name
                                  )
                                }
                              />
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isUser && (
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#251e1c] text-white dark:bg-[#ea4c16]">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="inline-flex items-center gap-2.5 rounded-2xl border border-[#ebe2d8] bg-white px-4 py-2.5 text-xs font-medium text-[#6f6159] shadow-2xs dark:border-[#2e2621] dark:bg-[#1b1613] dark:text-[#a6988f]">
              <Loader2 className="h-4 w-4 animate-spin text-[#ea4c16]" />
              <span>Twiggy Genie is thinking</span>
              <span className="inline-flex gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#ea4c16]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#ea4c16] [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#ea4c16] [animation-delay:240ms]" />
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input & Suggested Prompts */}
        <div className="border-t border-[#f2eae1] bg-white px-5 py-4 dark:border-[#2e2621] dark:bg-[#1b1613]">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || !sessionId}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-[#ebe2d8] bg-[#fcf8f3] px-3 py-1 text-[11px] font-semibold text-[#5c4e47] transition-colors hover:border-[#f8b08b] hover:bg-[#fff2ea] hover:text-[#c93809] disabled:opacity-50 dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor="agent-chat-input" className="sr-only">
              Message Twiggy Genie
            </label>
            <input
              id="agent-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1000}
              disabled={sending || !sessionId}
              placeholder="Ask for spicy veg dishes, add items to cart, or place an order..."
              className={`${uiClasses.inputField} flex-1 py-2.5 text-sm`}
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || !sessionId}
              className={`${uiClasses.primaryBtn} px-4 py-2.5 text-sm`}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
