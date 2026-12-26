"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  LogIn,
  Package,
  ShoppingBag,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/commerce/CartProvider";
import { uiClasses } from "@/components/ui/DesignSystem";
import type { OrderStatus, OrderView } from "@/types/commerce";

const STATUS_FILTERS: Array<{ value: "" | OrderStatus; label: string }> = [
  { value: "", label: "All Orders" },
  { value: "confirmed", label: "Confirmed" },
  { value: "preparing", label: "Preparing" },
  { value: "out_for_delivery", label: "Out for Delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  confirmed:
    "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  preparing:
    "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  out_for_delivery:
    "bg-orange-50 text-[#c93809] dark:bg-[#2c1a12] dark:text-[#ff9c73]",
  delivered:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200",
  cancelled:
    "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
};

function OrdersPageInner() {
  const { sessionId } = useCart();
  const { user, loadingAuth } = useOptionalAuth();

  const [orders, setOrders] = useState<OrderView[]>([]);
  const [statusFilter, setStatusFilter] = useState<"" | OrderStatus>("");
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (loadingAuth || !sessionId) {
      return;
    }

    let cancelled = false;
    async function fetchOrders() {
      setLoadingOrders(true);
      setErrorMessage(null);
      try {
        const params = new URLSearchParams({ sessionId, limit: "20" });
        if (statusFilter) {
          params.set("status", statusFilter);
        }
        const response = await fetch(`/api/orders?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await response.json()) as {
          orders?: OrderView[];
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok) {
          setErrorMessage(data.error ?? "Unable to load your order history.");
          setOrders([]);
          return;
        }
        setOrders(data.orders ?? []);
      } catch {
        if (!cancelled) {
          setErrorMessage("Network error while loading orders.");
        }
      } finally {
        if (!cancelled) {
          setLoadingOrders(false);
        }
      }
    }

    void fetchOrders();
    return () => {
      cancelled = true;
    };
  }, [loadingAuth, sessionId, statusFilter]);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
            My Orders
          </h1>
          <p className="mt-1 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
            {user
              ? `Showing simulated orders saved to ${user.email}.`
              : "Showing orders from this guest browser session."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!user && (
            <Link href="/login?next=/orders" className={uiClasses.secondaryBtn}>
              <LogIn className="h-3.5 w-3.5 text-[#ea4c16]" />
              Log In to Sync Orders
            </Link>
          )}
          <Link href="/restaurants" className={uiClasses.primaryBtn}>
            <ShoppingBag className="h-3.5 w-3.5" />
            Order Food
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((opt) => {
          const active = statusFilter === opt.value;
          return (
            <button
              key={opt.value || "all"}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? "bg-[#ea4c16] text-white"
                  : "border border-[#e3d9cf] bg-white text-[#4c3e37] hover:border-[#f8b08b] dark:border-[#342a24] dark:bg-[#1b1613] dark:text-[#d4c8c0]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loadingOrders ? (
        <div className="space-y-3">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="h-32 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <section className={`p-8 text-center ${uiClasses.cardSurface}`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
            <Package className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            No orders found
          </h2>
          <p className="mt-1 text-sm text-[#6f6159] dark:text-[#a6988f]">
            {statusFilter
              ? `You don't have any ${statusFilter.replace("_", " ")} orders yet.`
              : "Add dishes from any restaurant menu or ask Twiggy Genie to build your meal."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link href="/restaurants" className={uiClasses.primaryBtn}>
              Browse Restaurants
            </Link>
            <Link href="/assistant" className={uiClasses.secondaryBtn}>
              Ask AI Genie
            </Link>
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <article
              key={order.id}
              className={`p-5 ${uiClasses.cardInteractive}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                      Order {order.id}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                        STATUS_BADGE_MAP[order.status]
                      }`}
                    >
                      {order.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#7a6d66] dark:text-[#9e9189]">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(order.createdAt).toLocaleString()} · Simulated ETA{" "}
                    {order.estimatedEtaMinutes} mins
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                    ₹{order.total}
                  </p>
                  <p className="text-[11px] text-[#7a6d66] dark:text-[#9e9189]">
                    {order.items.reduce((sum, i) => sum + i.quantity, 0)} item(s)
                  </p>
                </div>
              </div>

              <div className="mt-3 border-t border-[#f2eae1] pt-3 dark:border-[#2e2621]">
                <p className="text-xs font-medium text-[#5c4f48] dark:text-[#b4a79e]">
                  {order.items
                    .map((item) => `${item.quantity}x ${item.dishName}`)
                    .join(" · ")}
                </p>
                <div className="mt-3 flex justify-end">
                  <Link
                    href={`/orders/${encodeURIComponent(order.id)}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#ea4c16] hover:underline"
                  >
                    View Order Timeline
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-10">
          <div className="h-64 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
        </div>
      }
    >
      <OrdersPageInner />
    </Suspense>
  );
}
