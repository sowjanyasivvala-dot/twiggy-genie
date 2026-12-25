"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bot,
  Loader2,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { QuantityStepper, VegIndicator } from "@/components/ui/DesignSystem";
import type { AgentChatResponse } from "@/types/agent";

const QUICK_PROMPTS = [
  "Spicy veg biryani under ₹250",
  "Affordable breakfast in Bengaluru",
  "Show my cart",
] as const;

interface QuickMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AgentChatResponse;
}

export function FloatingGenieWidget() {
  const pathname = usePathname();
  const {
    sessionId,
    isCartOpen,
    addToCart,
    updateQuantity,
    getDishQuantity,
    mutatingDishId,
    syncCart,
    syncOrder,
  } = useCart();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<QuickMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Ask Twiggy Genie for veg/Jain dishes, budget filters, or instant cart updates.",
    },
  ]);
  const nextIdRef = useRef(1);

  function createMsgId(prefix: string): string {
    const id = nextIdRef.current;
    nextIdRef.current += 1;
    return `${prefix}_${id}`;
  }

  if (pathname?.startsWith("/assistant") || isCartOpen) {
    return null;
  }

  async function sendQuickMessage(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed || sending || !sessionId) return;

    const userMsg: QuickMessage = {
      id: createMsgId("q_u"),
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const response = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: trimmed,
        }),
      });
      const data = (await response.json()) as
        | AgentChatResponse
        | { error?: string };

      if (!("assistantMessage" in data)) {
        setMessages((prev) => [
          ...prev,
          {
            id: createMsgId("q_e"),
            role: "assistant",
            text:
              "error" in data && typeof data.error === "string"
                ? data.error
                : "Unable to reach Twiggy Genie right now.",
          },
        ]);
        return;
      }

      if (data.actionResult?.cart) syncCart(data.actionResult.cart);
      if (data.actionResult?.order && data.requestedAction === "place_order") {
        syncOrder(data.actionResult.order);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: createMsgId("q_a"),
          role: "assistant",
          text: data.assistantMessage,
          response: data,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: createMsgId("q_net"),
          role: "assistant",
          text: "Network error reaching Twiggy Genie. Please try again.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuickMessage(input);
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label="Quick Twiggy Genie chat panel"
          className="flex h-[460px] w-[min(370px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl border border-[#e5d8cb] bg-white shadow-[0_22px_50px_rgba(35,26,22,0.22)] dark:border-[#342a24] dark:bg-[#1b1613]"
        >
          <div className="flex items-center justify-between border-b border-[#ebe2d8] bg-gradient-to-r from-[#fff2e0] to-white px-4 py-3.5 dark:border-[#2e2621] dark:from-[#261b14] dark:to-[#1b1613]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ea4c16] text-white shadow-xs">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                  Twiggy Genie Quick Chat
                </h2>
                <p className="text-[11px] font-medium text-[#7a6d66] dark:text-[#9e9189]">
                  Live PostgreSQL &amp; Gemini concierge
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href="/assistant"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 rounded-full border border-[#e3d9cf] bg-white px-2.5 py-1 text-[11px] font-bold text-[#c93809] hover:border-[#ea4c16] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#ff9c73]"
              >
                Full View
                <ArrowRight className="h-3 w-3" />
              </Link>
              <button
                type="button"
                aria-label="Close quick AI chat"
                onClick={() => setOpen(false)}
                className="rounded-full p-1.5 text-[#6f6159] transition-colors hover:bg-[#fcf5ed] dark:text-[#a6988f] dark:hover:bg-[#2a211c]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#fcf8f3] p-3.5 dark:bg-[#14100e]">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      isUser
                        ? "bg-[#ea4c16] font-medium text-white"
                        : "border border-[#ebe2d8] bg-white text-[#231a16] shadow-2xs dark:border-[#2e2621] dark:bg-[#1b1613] dark:text-[#faf5ef]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {msg.response && msg.response.recommendations.length > 0 && (
                    <div className="mt-2 w-full space-y-2">
                      {msg.response.recommendations.slice(0, 3).map((item) => {
                        const qty = getDishQuantity(item.dish.id);
                        return (
                          <div
                            key={item.dish.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#ebe2d8] bg-white p-2.5 text-xs shadow-2xs dark:border-[#2e2621] dark:bg-[#1b1613]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <VegIndicator
                                  vegType={item.dish.veg_type}
                                  showLabel={false}
                                />
                                <p className="truncate font-bold text-[#231a16] dark:text-[#faf5ef]">
                                  {item.dish.name}
                                </p>
                              </div>
                              <p className="truncate text-[11px] text-[#7a6d66] dark:text-[#9e9189]">
                                {item.restaurant.name} &middot; ₹{item.dish.price}
                              </p>
                            </div>
                            <QuantityStepper
                              compact
                              itemName={item.dish.name}
                              quantity={qty}
                              busy={mutatingDishId === item.dish.id}
                              disabledAdd={!item.restaurant.is_open}
                              onAdd={() => void addToCart(item.dish.id, 1)}
                              onChangeQuantity={(n) =>
                                void updateQuantity(item.dish.id, n)
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {sending && (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#ebe2d8] bg-white px-3 py-2 text-xs text-[#6f6159] dark:border-[#2e2621] dark:bg-[#1b1613] dark:text-[#a6988f]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ea4c16]" />
                <span>Finding dishes...</span>
              </div>
            )}
          </div>

          <div className="border-t border-[#ebe2d8] bg-white p-3 dark:border-[#2e2621] dark:bg-[#1b1613]">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending || !sessionId}
                  onClick={() => void sendQuickMessage(prompt)}
                  className="rounded-full border border-[#ebe2d8] bg-[#fcf8f3] px-2.5 py-1 text-[10px] font-semibold text-[#5c4e47] transition-colors hover:border-[#f8b08b] hover:bg-[#fff2ea] hover:text-[#c93809] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                aria-label="Quick message to Twiggy Genie"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Genie for dishes or cart help..."
                disabled={sending || !sessionId}
                className="flex-1 rounded-xl border border-[#dcd2c8] bg-[#fcf8f3] px-3 py-2 text-xs text-[#231a16] placeholder:text-[#8b7e76] focus:border-[#ea4c16] focus:bg-white focus:outline-none dark:border-[#342a24] dark:bg-[#120f0d] dark:text-[#faf5ef]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim() || !sessionId}
                aria-label="Send quick AI message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ea4c16] text-white transition-colors hover:bg-[#c93809] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Minimize AI Genie assistant" : "Open AI Genie assistant"}
        className="inline-flex items-center gap-2 rounded-full bg-[#251e1c] px-4 py-3 text-xs font-extrabold text-white shadow-[0_12px_28px_rgba(37,30,28,0.3)] transition-all hover:bg-[#3b2e2a] active:scale-[0.98] dark:bg-[#ea4c16] dark:hover:bg-[#c93809]"
      >
        <Sparkles className="h-4 w-4 text-[#ff8b52] dark:text-white" />
        <span>{open ? "Hide Genie" : "Ask Twiggy Genie"}</span>
      </button>
    </div>
  );
}
