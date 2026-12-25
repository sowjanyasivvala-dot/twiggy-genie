"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AgentChat } from "@/components/agent/AgentChat";
import { CartPanel } from "@/components/commerce/CartPanel";

function AssistantWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
      <div className="min-w-0">
        <AgentChat initialQuery={initialQuery} />
      </div>
      <div className="lg:sticky lg:top-24">
        <CartPanel />
      </div>
    </div>
  );
}

export default function AssistantPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
          AI Food Assistant
        </h1>
        <p className="mt-1 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
          Chat naturally with Twiggy Genie to discover dishes, refine by
          diet/budget, manage your cart, and confirm orders.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-3xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
        }
      >
        <AssistantWorkspaceInner />
      </Suspense>
    </main>
  );
}
