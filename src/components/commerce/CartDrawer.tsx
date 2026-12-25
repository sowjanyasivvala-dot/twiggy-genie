"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowRight, X } from "lucide-react";
import { CartPanel } from "@/components/commerce/CartPanel";
import { useCart } from "@/components/commerce/CartProvider";
import { uiClasses } from "@/components/ui/DesignSystem";

export function CartDrawer() {
  const { isCartOpen, closeCart, lastOrder } = useCart();

  useEffect(() => {
    if (!isCartOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeCart();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCartOpen, closeCart]);

  if (!isCartOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#231a16]/50 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart drawer"
      onClick={closeCart}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#ebe2d8] bg-[#fcf8f3] shadow-2xl dark:border-[#2e2621] dark:bg-[#120f0d]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#ebe2d8] bg-white px-5 py-4 dark:border-[#2e2621] dark:bg-[#1b1613]">
          <div>
            <h2 className="text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
              Cart &amp; Checkout
            </h2>
            <p className="text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Backend-verified prices &middot; Simulated delivery
            </p>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart drawer"
            className="rounded-full border border-[#e3d9cf] p-2 text-[#5c4e47] transition-colors hover:bg-[#fcf5ed] dark:border-[#342a24] dark:text-[#d4c8c0] dark:hover:bg-[#231c18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <CartPanel />

          {lastOrder && (
            <Link
              href={`/orders/${encodeURIComponent(lastOrder.id)}`}
              onClick={closeCart}
              className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <span>Track Order {lastOrder.id}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        <div className="border-t border-[#ebe2d8] bg-white px-5 py-3.5 dark:border-[#2e2621] dark:bg-[#1b1613]">
          <Link
            href="/cart"
            onClick={closeCart}
            className={`${uiClasses.secondaryBtn} w-full py-2.5`}
          >
            Open Full Cart Page
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
