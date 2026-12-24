"use client";

import { useState } from "react";
import { Bot, Sparkles, Store } from "lucide-react";
import { AgentChat } from "@/components/agent/AgentChat";
import { CartPanel } from "@/components/commerce/CartPanel";
import { CartProvider, useCart } from "@/components/commerce/CartProvider";
import { RestaurantExplorer } from "@/components/commerce/RestaurantExplorer";
import { RecommendationExplorer } from "@/components/recommendation/RecommendationExplorer";

type WorkspaceTab = "chat" | "recommend" | "restaurants";

function WorkspaceContent() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const { cart } = useCart();

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Discovery modes"
          className="inline-flex flex-wrap rounded-xl border border-neutral-200 bg-white p-1 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "chat"}
            onClick={() => setActiveTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "chat"
                ? "bg-orange-500 text-white"
                : "text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            AI Chat Assistant
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "recommend"}
            onClick={() => setActiveTab("recommend")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "recommend"
                ? "bg-orange-500 text-white"
                : "text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Recommendations
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "restaurants"}
            onClick={() => setActiveTab("restaurants")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "restaurants"
                ? "bg-orange-500 text-white"
                : "text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            Browse Restaurants & Menus
          </button>
        </div>

        <div className="rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-semibold text-orange-800">
          Cart: {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"} · ₹
          {cart.total}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {activeTab === "chat" ? (
            <AgentChat />
          ) : activeTab === "recommend" ? (
            <RecommendationExplorer />
          ) : (
            <RestaurantExplorer />
          )}
        </div>

        <div className="lg:sticky lg:top-6">
          <CartPanel />
        </div>
      </div>
    </div>
  );
}

export function TwiggyWorkspace() {
  return (
    <CartProvider>
      <WorkspaceContent />
    </CartProvider>
  );
}
