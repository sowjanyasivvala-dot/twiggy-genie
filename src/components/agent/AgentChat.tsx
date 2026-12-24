"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  User,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
import type { AgentChatResponse } from "@/types/agent";

const SUGGESTED_PROMPTS = [
  "Suggest spicy vegetarian food in Hyderabad.",
  "Show me biryani under ₹250.",
  "Find affordable breakfast in Bengaluru.",
  "Show my cart.",
] as const;

interface ChatMessageEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
  isError?: boolean;
}

export function AgentChat() {
  const {
    sessionId,
    addToCart,
    updateQuantity,
    getDishQuantity,
    mutatingDishId,
    syncCart,
    syncOrder,
  } = useCart();

  const [messages, setMessages] = useState<ChatMessageEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I am Twiggy Genie. Ask me for dish recommendations, restaurant menus, or tell me what to add to your cart.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const nextIdRef = useRef(1);

  function createEntryId(prefix: string): string {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    return `${prefix}_${id}`;
  }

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
      const response = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: trimmed,
          ...(confirmOrder ? { confirmOrder: true } : {}),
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

  return (
    <section
      aria-label="Twiggy Genie AI Chat Assistant"
      className="space-y-4"
    >
      <div className="rounded-2xl border border-neutral-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-500 text-white">
              <Bot className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-neutral-950">
                Twiggy Genie Assistant
              </h2>
              <p className="text-xs text-neutral-500">
                Powered by Gemini function calling &amp; verified catalog tools
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-700">
            <Sparkles className="h-3 w-3" />
            Multi-turn Memory
          </span>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorBanner}</span>
          </div>
        )}

        <div className="max-h-[540px] space-y-4 overflow-y-auto p-5">
          {messages.map((entry) => {
            const isUser = entry.role === "user";
            const resp = entry.response;

            return (
              <div
                key={entry.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600">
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
                          ? "border border-rose-200 bg-rose-50 text-rose-900"
                          : "border border-neutral-200 bg-neutral-50 text-neutral-900"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{entry.text}</p>
                  </div>

                  {resp?.actionResult?.status === "ok" &&
                    resp.actionResult.cart &&
                    resp.requestedAction !== "place_order" && (
                      <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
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
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-950">
                        <p className="font-semibold">
                          Confirm Your Order (₹
                          {resp.actionResult.orderPreview.total})
                        </p>
                        <ul className="mt-2 space-y-1 text-amber-900">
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
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Order {resp.actionResult.order.id}
                        </span>
                        <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
                          {resp.actionResult.order.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-emerald-900">
                        Total: ₹{resp.actionResult.order.total} · ETA:{" "}
                        {resp.actionResult.order.estimatedEtaMinutes} mins
                      </p>
                    </div>
                  )}

                  {resp && resp.recommendations.length > 0 && (
                    <div className="grid gap-3 text-left sm:grid-cols-2">
                      {resp.recommendations.slice(0, 6).map((item) => {
                        const vegStyle = VEG_BADGE_STYLES[item.dish.veg_type];
                        const qty = getDishQuantity(item.dish.id);
                        const isBusy = mutatingDishId === item.dish.id;

                        return (
                          <article
                            key={item.dish.id}
                            className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-xs"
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
                                  <h3 className="mt-1.5 text-xs font-semibold text-neutral-950">
                                    #{item.rank} {item.dish.name}
                                  </h3>
                                  <p className="text-[11px] text-neutral-600">
                                    {item.restaurant.name}
                                  </p>
                                </div>
                                <span className="text-sm font-bold text-neutral-950">
                                  ₹{item.dish.price}
                                </span>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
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

                            <div className="mt-3 flex justify-end border-t border-neutral-100 pt-2">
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
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-200 text-neutral-700">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
              <span>Twiggy Genie is thinking...</span>
            </div>
          )}
        </div>

        <div className="border-t border-neutral-100 px-5 py-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || !sessionId}
                onClick={() => void sendMessage(prompt)}
                className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-[11px] font-medium text-neutral-700 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50"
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
              className="flex-1 rounded-xl border border-neutral-300 bg-neutral-50/60 px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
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
