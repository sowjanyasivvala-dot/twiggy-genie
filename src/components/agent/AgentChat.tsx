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
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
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
              className="h-12 animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-800"
            />
          ))}
        </div>
      );
    }

    if (conversations.length === 0) {
      return (
        <div className="p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
          <MessageSquare className="mx-auto h-6 w-6 text-neutral-300 dark:text-neutral-600" />
          <p className="mt-2 font-medium">No saved conversations yet</p>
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
                  ? "border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-100"
                  : "border-transparent bg-transparent text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800/80"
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
                <p className="truncate font-semibold">{conv.title}</p>
                <p className="mt-0.5 text-[10px] text-neutral-500 dark:text-neutral-400">
                  {conv.messageCount} msgs
                  {conv.dietPreference ? ` · ${conv.dietPreference}` : ""}
                  {conv.budgetPreference ? ` · ≤₹${conv.budgetPreference}` : ""}
                </p>
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteConversation(conv.id)}
                aria-label={`Delete conversation ${conv.title}`}
                className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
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
      className="grid items-start gap-4 md:grid-cols-[240px_minmax(0,1fr)]"
    >
      {/* Desktop Conversation History Sidebar */}
      <aside
        aria-label="Conversation history"
        className="hidden overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-xs md:block dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3.5 dark:border-neutral-800">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-900 dark:text-white">
            <History className="h-4 w-4 text-orange-500" />
            <span>History</span>
          </div>
          <button
            type="button"
            onClick={() => void handleNewConversation()}
            disabled={sending || !sessionId}
            aria-label="Start new conversation"
            className="rounded-lg border border-neutral-200 px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:border-orange-300 hover:text-orange-700 dark:border-neutral-700 dark:text-neutral-200"
          >
            + New
          </button>
        </div>
        <div className="max-h-[540px] overflow-y-auto">
          {renderHistoryList()}
        </div>
      </aside>

      {/* Mobile History Drawer */}
      {mobileHistoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversation history drawer"
          className="fixed inset-0 z-50 flex bg-neutral-950/50 md:hidden"
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="flex h-full w-72 flex-col bg-white shadow-xl dark:bg-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3.5 dark:border-neutral-800">
              <span className="text-sm font-bold text-neutral-950 dark:text-white">
                Conversations
              </span>
              <button
                type="button"
                aria-label="Close history drawer"
                onClick={() => setMobileHistoryOpen(false)}
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderHistoryList()}</div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 bg-gradient-to-r from-orange-50/80 to-white px-5 py-4 dark:border-neutral-800 dark:from-neutral-900 dark:to-neutral-900">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-2xs">
              <Bot className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
                Twiggy Genie Assistant
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Gemini AI &middot; Guardrailed MCP tools &middot; Persistent
                memory
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 md:hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
            >
              <History className="h-3.5 w-3.5" />
              History
            </button>

            <span className="hidden items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-700 sm:inline-flex dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300">
              <Sparkles className="h-3 w-3" />
              PostgreSQL Memory
            </span>

            <button
              type="button"
              onClick={() => void handleNewConversation()}
              disabled={sending || !sessionId}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-orange-300 hover:text-orange-700 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Conversation
            </button>
          </div>
        </div>

        {/* Dietary & Budget Controls */}
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-100 bg-neutral-50/70 px-5 py-3 text-xs dark:border-neutral-800 dark:bg-neutral-950/40">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="agent-diet-select"
              className="font-semibold text-neutral-700 dark:text-neutral-300"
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
              className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-900 focus:border-orange-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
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
              className="font-semibold text-neutral-700 dark:text-neutral-300"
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
              className="w-24 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs text-neutral-900 focus:border-orange-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-neutral-700 dark:text-neutral-300">
              Avoid:
            </span>
            {ALLERGEN_OPTIONS.map((allergen) => {
              const active = excludedAllergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                    active
                      ? "border-orange-500 bg-orange-500 text-white"
                      : "border-neutral-200 bg-white text-neutral-600 hover:border-orange-300 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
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
            className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Messages */}
        <div className="max-h-[540px] space-y-4 overflow-y-auto p-5">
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
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-300">
                    <Bot className="h-4 w-4" />
                  </span>
                )}

                <div
                  className={`max-w-[88%] space-y-3 ${isUser ? "items-end text-right" : ""}`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? "bg-orange-500 text-white"
                        : entry.isError
                          ? "border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
                          : "border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-100"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{entry.text}</p>
                  </div>

                  {resp?.actionResult?.status === "ok" &&
                    resp.actionResult.cart &&
                    resp.requestedAction !== "place_order" && (
                      <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                        <ShoppingBag className="h-3.5 w-3.5 text-emerald-700" />
                        <span>
                          Cart updated: {resp.actionResult.cart.itemCount}{" "}
                          {resp.actionResult.cart.itemCount === 1
                            ? "item"
                            : "items"}{" "}
                          · ₹{resp.actionResult.cart.total}
                        </span>
                      </div>
                    )}

                  {resp?.requiresConfirmation &&
                    resp.actionResult?.orderPreview && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
                        <p className="font-semibold">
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
                              <span className="font-semibold">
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
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Confirm &amp; Place Order
                        </button>
                      </div>
                    )}

                  {resp?.actionResult?.order && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Order {resp.actionResult.order.id}
                        </span>
                        <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
                          {resp.actionResult.order.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-1">
                        Total: ₹{resp.actionResult.order.total} · Simulated ETA:{" "}
                        {resp.actionResult.order.estimatedEtaMinutes} mins
                      </p>
                      <Link
                        href={`/orders/${encodeURIComponent(resp.actionResult.order.id)}`}
                        className="mt-2 inline-block font-semibold text-emerald-800 underline dark:text-emerald-300"
                      >
                        View Order Timeline &rarr;
                      </Link>
                    </div>
                  )}

                  {/* Restaurant Recommendation Cards */}
                  {restaurants.length > 0 && (
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {restaurants.slice(0, 4).map((restaurant) => (
                        <Link
                          key={restaurant.id}
                          href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
                          className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-2xs transition-colors hover:border-orange-300 dark:border-neutral-800 dark:bg-neutral-950"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600">
                                <Store className="h-3 w-3" />
                                {restaurant.cuisine}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                                <Star className="h-3 w-3 text-orange-500" />
                                {restaurant.rating.toFixed(1)}
                              </span>
                            </div>
                            <h3 className="mt-1 text-xs font-bold text-neutral-950 dark:text-white">
                              {restaurant.name}
                            </h3>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {restaurant.city} &middot;{" "}
                              {restaurant.is_open ? "Open" : "Closed"}
                            </p>
                          </div>
                          <span className="mt-2 text-[11px] font-semibold text-orange-600">
                            Browse Menu &rarr;
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Dish Recommendation Cards */}
                  {resp && resp.recommendations.length > 0 && (
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {resp.recommendations.slice(0, 6).map((item) => {
                        const vegStyle = VEG_BADGE_STYLES[item.dish.veg_type];
                        const qty = getDishQuantity(item.dish.id);
                        const isBusy = mutatingDishId === item.dish.id;

                        return (
                          <article
                            key={item.dish.id}
                            className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-2xs dark:border-neutral-800 dark:bg-neutral-950"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${vegStyle.badgeClass}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${vegStyle.dotClass}`}
                                    />
                                    {vegStyle.label}
                                  </span>
                                  <h3 className="mt-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
                                    #{item.rank} {item.dish.name}
                                  </h3>
                                  <Link
                                    href={`/restaurants/${encodeURIComponent(item.restaurant.id)}`}
                                    className="text-[11px] text-neutral-600 hover:text-orange-600 dark:text-neutral-400"
                                  >
                                    {item.restaurant.name}
                                  </Link>
                                </div>
                                <span className="text-sm font-bold text-neutral-950 dark:text-white">
                                  ₹{item.dish.price}
                                </span>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                                <span className="inline-flex items-center gap-0.5">
                                  <MapPin className="h-3 w-3" />
                                  {item.restaurant.city}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Star className="h-3 w-3 text-orange-500" />
                                  {item.dish.rating.toFixed(1)}
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Flame className="h-3 w-3 text-orange-500" />
                                  {item.dish.spice_level}/5
                                </span>
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="h-3 w-3" />
                                  {item.dish.prep_minutes}m
                                </span>
                              </div>
                            </div>

                            <div className="mt-3 flex justify-end border-t border-neutral-100 pt-2 dark:border-neutral-800">
                              {qty > 0 ? (
                                <div className="inline-flex items-center rounded-lg border border-orange-300 bg-orange-50">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void updateQuantity(item.dish.id, qty - 1)
                                    }
                                    className="px-2 py-1 text-orange-700 hover:bg-orange-100"
                                    aria-label={`Decrease ${item.dish.name}`}
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-[1.5rem] text-center text-[11px] font-bold text-orange-900">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void updateQuantity(item.dish.id, qty + 1)
                                    }
                                    className="px-2 py-1 text-orange-700 hover:bg-orange-100"
                                    aria-label={`Increase ${item.dish.name}`}
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy || !item.restaurant.is_open}
                                  onClick={() => void addToCart(item.dish.id, 1)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                                >
                                  <Plus className="h-3 w-3" />
                                  Add
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isUser && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
              <span>Twiggy Genie is thinking...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input & Suggested Prompts */}
        <div className="border-t border-neutral-100 px-5 py-4 dark:border-neutral-800">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || !sessionId}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-[11px] font-medium text-neutral-700 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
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
              className="flex-1 rounded-xl border border-neutral-300 bg-neutral-50/60 px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || !sessionId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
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
