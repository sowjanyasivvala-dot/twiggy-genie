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
          <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
            Your Shopping Cart
          </h1>
          <p className="mt-1 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
            Review items, adjust quantities, and confirm your simulated order.
          </p>
        </div>

        <Link
          href="/restaurants"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3d9cf] bg-white px-3.5 py-2 text-xs font-bold text-[#231a16] transition-colors hover:border-[#f8b08b] hover:bg-[#fff6ec] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef]"
        >
          <ShoppingBag className="h-3.5 w-3.5 text-[#ea4c16]" />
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
