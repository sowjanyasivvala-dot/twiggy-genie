"use client";

import { useEffect, type ReactNode } from "react";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShoppingBag,
  X,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";

export function CartToast(): ReactNode {
  const {
    cartNotice,
    cartError,
    pendingConflict,
    mutatingDishId,
    openCart,
    clearCartNotice,
    clearCartError,
    resolveConflictAndAdd,
    dismissConflict,
  } = useCart();

  useEffect(() => {
    if (!cartNotice) return;
    const timer = window.setTimeout(() => {
      clearCartNotice();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [cartNotice, clearCartNotice]);

  if (!cartNotice && !cartError && !pendingConflict) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed bottom-24 left-4 right-4 z-50 mx-auto flex max-w-md flex-col gap-2 sm:left-6 sm:right-auto">
      {pendingConflict ? (
        <div
          role="alert"
          className="pointer-events-auto rounded-2xl border border-amber-300 bg-white p-4 shadow-[0_14px_34px_rgba(35,26,22,0.18)] dark:border-amber-700 dark:bg-[#1b1613]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-extrabold">Replace existing cart?</p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  {pendingConflict.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissConflict}
              aria-label="Dismiss restaurant switch notice"
              className="rounded-lg p-1 text-[#7a6d66] hover:bg-[#fcf5ed]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={mutatingDishId !== null}
              onClick={() => void resolveConflictAndAdd()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ea4c16] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#c93809] disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Switch Restaurant &amp; Add
            </button>
            <button
              type="button"
              onClick={dismissConflict}
              className="rounded-xl border border-[#e3d9cf] px-3 py-1.5 text-xs font-semibold text-[#4c3e37] hover:bg-[#fcf5ed] dark:border-[#342a24] dark:text-[#d4c8c0]"
            >
              Keep Current Cart
            </button>
          </div>
        </div>
      ) : null}

      {cartError && !pendingConflict ? (
        <div
          role="alert"
          className="pointer-events-auto flex items-start justify-between gap-2.5 rounded-2xl border border-rose-200 bg-white p-3.5 text-xs text-rose-900 shadow-[0_12px_30px_rgba(35,26,22,0.16)] dark:border-rose-900 dark:bg-[#1b1613] dark:text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span className="font-semibold">{cartError}</span>
          </div>
          <button
            type="button"
            onClick={clearCartError}
            aria-label="Dismiss cart error"
            className="rounded-lg p-1 text-rose-700 hover:bg-rose-50 dark:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {cartNotice ? (
        <div
          role="status"
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5 text-xs text-emerald-950 shadow-[0_12px_30px_rgba(35,26,22,0.16)] dark:border-emerald-900 dark:bg-[#1b1613] dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{cartNotice}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCart}
              className="inline-flex items-center gap-1 rounded-lg bg-[#fff2ea] px-2.5 py-1 text-[11px] font-bold text-[#c93809] hover:bg-[#ffe5d6] dark:bg-[#2c1a12] dark:text-[#ff9c73]"
            >
              <ShoppingBag className="h-3 w-3" />
              View Cart
            </button>
            <button
              type="button"
              onClick={clearCartNotice}
              aria-label="Dismiss cart notification"
              className="rounded-lg p-1 text-[#7a6d66] hover:bg-[#fcf5ed]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
