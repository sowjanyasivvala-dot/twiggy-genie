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
      <div className="flex items-center justify-center rounded-3xl border border-neutral-200 bg-white py-16 text-sm text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-orange-500" />
        Loading order {orderId}...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center dark:border-rose-900 dark:bg-rose-950/60">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
        <h1 className="mt-3 text-lg font-bold text-rose-950 dark:text-rose-100">
          Order Unavailable
        </h1>
        <p className="mt-1 text-sm text-rose-700 dark:text-rose-200">
          {error ?? "Order could not be found."}
        </p>
        <Link
          href="/restaurants"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-600"
        >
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
      <div className="rounded-3xl border border-emerald-200 bg-emerald-50/80 p-6 dark:border-emerald-800 dark:bg-emerald-950/40">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Simulated Order &amp; Delivery Confirmation
              </p>
              <h1 className="mt-0.5 font-mono text-xl font-bold text-emerald-950 dark:text-white">
                {order.id}
              </h1>
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-200">
                Simulated ETA: {order.estimatedEtaMinutes} mins &middot; Placed{" "}
                {new Date(order.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchOrder(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-700 dark:bg-neutral-900 dark:text-emerald-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh Status
          </button>
        </div>

        <p className="mt-4 rounded-xl border border-emerald-200 bg-white/80 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-neutral-900/70 dark:text-emerald-200">
          Note: Twiggy Genie is a commerce simulation—no real payment was
          charged and no physical delivery is dispatched.
        </p>
      </div>

      {/* Status Timeline */}
      <section
        aria-label="Order status timeline"
        className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Order Status Timeline
          </h2>
          <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold capitalize text-orange-700">
            {order.status.replace(/_/g, " ")}
          </span>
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
                className={`rounded-2xl border p-4 ${
                  reached
                    ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-neutral-200 bg-neutral-50/60 opacity-60 dark:border-neutral-800 dark:bg-neutral-950"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    reached ? "text-emerald-600" : "text-neutral-400"
                  }`}
                />
                <p className="mt-2.5 text-xs font-bold text-neutral-950 dark:text-white">
                  {step.label}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                  {step.description}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Ordered Items */}
      <section className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Ordered Items
        </h2>
        <ul className="mt-4 divide-y divide-neutral-100 dark:divide-neutral-800">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-semibold text-neutral-900 dark:text-white">
                  {item.quantity} × {item.dishName}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {item.restaurantName} &middot; ₹{item.unitPrice} each
                </p>
              </div>
              <span className="font-bold text-neutral-950 dark:text-white">
                ₹{item.lineTotal}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-1.5 border-t border-neutral-200 pt-4 text-sm dark:border-neutral-800">
          <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
            <span>Subtotal</span>
            <span>₹{order.subtotal}</span>
          </div>
          <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
            <span>Delivery Fee (Simulated)</span>
            <span className="text-emerald-600">Free</span>
          </div>
          <div className="flex justify-between pt-2 text-base font-bold text-neutral-950 dark:text-white">
            <span>Total</span>
            <span>₹{order.total}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/restaurants"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-orange-600"
          >
            <ShoppingBag className="h-4 w-4" />
            Continue Shopping
          </Link>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:border-orange-300 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            Back to AI Assistant
          </Link>
        </div>
      </section>
    </div>
  );
}
