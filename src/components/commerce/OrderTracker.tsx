"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { FoodPhoto, uiClasses } from "@/components/ui/DesignSystem";
import type { OrderStatus, OrderView } from "@/types/commerce";

const STATUS_TIMELINE: Array<{
  key: OrderStatus;
  label: string;
  description: string;
}> = [
  {
    key: "confirmed",
    label: "Order Confirmed",
    description: "Verified by backend order service",
  },
  {
    key: "preparing",
    label: "Kitchen Preparing",
    description: "Freshly cooked at the restaurant",
  },
  {
    key: "out_for_delivery",
    label: "Out for Delivery (Simulated)",
    description: "Simulated courier en route",
  },
  {
    key: "delivered",
    label: "Delivered (Simulated)",
    description: "Simulated handoff complete",
  },
];

export function OrderTracker({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchOrder(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}`,
        { cache: "no-store" }
      );
      const data = (await response.json()) as {
        order?: OrderView;
        error?: string;
      };
      if (!response.ok || !data.order) {
        setError(data.error ?? "Order not found.");
        return;
      }
      setError(null);
      setOrder(data.order);
    } catch {
      setError("Unable to load order details right now.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        const data = (await response.json()) as {
          order?: OrderView;
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok || !data.order) {
          setError(data.error ?? "Order not found.");
          return;
        }
        setError(null);
        setOrder(data.order);
      } catch {
        if (!cancelled) {
          setError("Unable to load order details right now.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className={`flex items-center justify-center py-16 text-sm text-[#7a6d66] ${uiClasses.cardSurface}`}>
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#ea4c16]" />
        Loading order {orderId}...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center dark:border-rose-900 dark:bg-rose-950/60">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
        <h1 className="mt-3 text-lg font-extrabold text-rose-950 dark:text-rose-100">
          Order Unavailable
        </h1>
        <p className="mt-1 text-sm text-rose-700 dark:text-rose-200">
          {error ?? "Order could not be found."}
        </p>
        <Link href="/restaurants" className={`${uiClasses.primaryBtn} mt-5`}>
          Browse Restaurants
        </Link>
      </div>
    );
  }

  const currentStepIndex = Math.max(
    0,
    STATUS_TIMELINE.findIndex((s) => s.key === order.status)
  );

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-xs dark:border-emerald-800 dark:from-emerald-950/50 dark:to-[#1b1613]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Simulated Order &amp; Delivery Confirmation
              </p>
              <h1 className="mt-0.5 font-mono text-xl font-extrabold text-emerald-950 dark:text-white">
                {order.id}
              </h1>
              <p className="mt-1 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                Simulated ETA: {order.estimatedEtaMinutes} mins &middot; Placed{" "}
                {new Date(order.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchOrder(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-700 dark:bg-[#1b1613] dark:text-emerald-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh Status
          </button>
        </div>

        <p className="mt-4 rounded-xl border border-emerald-200 bg-white/85 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-[#14100e]/80 dark:text-emerald-200">
          Note: Twiggy Genie is a commerce simulation—no real payment was
          charged and no physical delivery is dispatched.
        </p>
      </div>

      {/* Status Timeline */}
      <section
        aria-label="Order status timeline"
        className={`p-6 ${uiClasses.cardSurface}`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold tracking-tight text-[#231a16] dark:text-[#faf5ef]">
            Order Status Timeline
          </h2>
          <span className="rounded-full border border-[#ffd4bc] bg-[#fff2ea] px-3 py-1 text-xs font-bold capitalize text-[#c93809] dark:border-[#4b3120] dark:bg-[#2c1a12] dark:text-[#ff9c73]">
            {order.status.replace(/_/g, " ")}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2" aria-hidden="true">
          {STATUS_TIMELINE.map((step, index) => {
            const reached =
              order.status !== "cancelled" && index <= currentStepIndex;
            return (
              <div
                key={step.key}
                className={`h-1.5 rounded-full transition-colors ${
                  reached
                    ? "bg-emerald-600"
                    : "bg-[#ebe2d8] dark:bg-[#2e2621]"
                }`}
              />
            );
          })}
        </div>

        <ol className="mt-5 grid gap-4 sm:grid-cols-4">
          {STATUS_TIMELINE.map((step, index) => {
            const reached =
              order.status !== "cancelled" && index <= currentStepIndex;
            const Icon =
              index === 0
                ? PackageCheck
                : index === 1
                  ? ChefHat
                  : index === 2
                    ? Truck
                    : Clock;
            return (
              <li
                key={step.key}
                className={`rounded-2xl border p-4 transition-colors ${
                  reached
                    ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-[#ebe2d8] bg-[#fcf8f3] opacity-65 dark:border-[#2e2621] dark:bg-[#14100e]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    reached ? "text-emerald-600" : "text-[#9e9189]"
                  }`}
                />
                <p className="mt-2.5 text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                  {step.label}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#6f6159] dark:text-[#a6988f]">
                  {step.description}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Ordered Items */}
      <section className={`p-6 ${uiClasses.cardSurface}`}>
        <h2 className="text-lg font-extrabold tracking-tight text-[#231a16] dark:text-[#faf5ef]">
          Ordered Items
        </h2>
        <ul className="mt-4 divide-y divide-[#f2eae1] dark:divide-[#2e2621]">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-3.5 text-sm"
            >
              <div className="flex items-center gap-3">
                <FoodPhoto
                  dishId={item.dishId}
                  dishName={item.dishName}
                  className="h-12 w-12 shrink-0 rounded-xl"
                />
                <div>
                  <p className="font-bold text-[#231a16] dark:text-[#faf5ef]">
                    {item.quantity} × {item.dishName}
                  </p>
                  <p className="text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
                    {item.restaurantName} &middot; ₹{item.unitPrice} each
                  </p>
                </div>
              </div>
              <span className="font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                ₹{item.lineTotal}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-1.5 border-t border-[#ebe2d8] pt-4 text-sm dark:border-[#2e2621]">
          <div className="flex justify-between text-[#6f6159] dark:text-[#a6988f]">
            <span>Subtotal</span>
            <span>₹{order.subtotal}</span>
          </div>
          <div className="flex justify-between text-[#6f6159] dark:text-[#a6988f]">
            <span>Delivery Fee (Simulated)</span>
            <span className="font-bold text-emerald-600">Free</span>
          </div>
          <div className="flex justify-between pt-2 text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            <span>Total</span>
            <span>₹{order.total}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/restaurants" className={uiClasses.primaryBtn}>
            <ShoppingBag className="h-4 w-4" />
            Continue Shopping
          </Link>
          <Link href="/assistant" className={uiClasses.secondaryBtn}>
            Back to AI Assistant
          </Link>
        </div>
      </section>
    </div>
  );
}
