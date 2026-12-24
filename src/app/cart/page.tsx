"use client";

import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { CartPanel } from "@/components/commerce/CartPanel";
import { useCart } from "@/components/commerce/CartProvider";

export default function CartPage() {
  const { lastOrder } = useCart();

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            Your Shopping Cart
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Review items, adjust quantities, and confirm your simulated order.
          </p>
        </div>

        <Link
          href="/restaurants"
          className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:border-orange-300 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Browse More Dishes
        </Link>
      </div>

      <CartPanel />

      {lastOrder && (
        <Link
          href={`/orders/${encodeURIComponent(lastOrder.id)}`}
          className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <span>View Full Order Timeline ({lastOrder.id})</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </main>
  );
}
