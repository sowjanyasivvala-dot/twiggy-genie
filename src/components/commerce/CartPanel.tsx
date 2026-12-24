"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";

export function CartPanel() {
  const {
    cart,
    loadingCart,
    mutatingDishId,
    submittingOrder,
    cartError,
    lastOrder,
    updateQuantity,
    removeItem,
    clearCart,
    placeOrder,
    refreshOrderStatus,
    dismissLastOrder,
    clearCartError,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [refreshingOrder, setRefreshingOrder] = useState(false);

  async function handleCheckoutSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await placeOrder({
      customerName,
      deliveryAddress,
      notes,
    });
    if (created) {
      setNotes("");
    }
  }

  async function handleRefreshOrder() {
    if (!lastOrder) return;
    setRefreshingOrder(true);
    await refreshOrderStatus(lastOrder.id);
    setRefreshingOrder(false);
  }

  return (
    <aside
      aria-label="Shopping cart and checkout"
      className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
            <ShoppingBag className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-neutral-950">
              Your Cart
            </h2>
            <p className="text-xs text-neutral-500">
              {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
            </p>
          </div>
        </div>

        {cart.items.length > 0 && (
          <button
            type="button"
            disabled={mutatingDishId !== null || submittingOrder}
            onClick={() => void clearCart()}
            className="text-xs font-medium text-neutral-500 transition-colors hover:text-rose-600 disabled:opacity-50"
          >
            Clear cart
          </button>
        )}
      </div>

      {cartError && (
        <div
          role="alert"
          className="mt-4 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{cartError}</span>
          </div>
          <button
            type="button"
            onClick={clearCartError}
            className="shrink-0 font-semibold text-rose-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {lastOrder && cart.items.length === 0 && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  Order Confirmed
                </p>
                <p className="mt-0.5 font-mono text-xs text-emerald-800">
                  {lastOrder.id}
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
              {lastOrder.status.replace(/_/g, " ")}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-900">
            <Clock className="h-3.5 w-3.5" />
            <span>Simulated ETA: {lastOrder.estimatedEtaMinutes} mins</span>
          </div>

          <ul className="mt-3 space-y-1.5 border-t border-emerald-200/80 pt-3 text-xs text-emerald-950">
            {lastOrder.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {item.quantity} × {item.dishName}
                </span>
                <span className="shrink-0 font-medium">₹{item.lineTotal}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between border-t border-emerald-200/80 pt-2.5 text-sm font-semibold text-emerald-950">
            <span>Total Paid (Simulated)</span>
            <span>₹{lastOrder.total}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link
              href={`/orders/${encodeURIComponent(lastOrder.id)}`}
              className="inline-flex flex-1 items-center justify-center rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
            >
              Track Order
            </Link>
            <button
              type="button"
              disabled={refreshingOrder}
              onClick={() => void handleRefreshOrder()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingOrder ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={dismissLastOrder}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
            >
              New Order
            </button>
          </div>
        </div>
      )}

      {loadingCart ? (
        <div className="flex items-center justify-center py-10 text-xs text-neutral-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-orange-500" />
          Loading cart...
        </div>
      ) : cart.items.length === 0 ? (
        !lastOrder && (
          <div className="py-10 text-center">
            <ShoppingBag className="mx-auto h-8 w-8 text-neutral-300" />
            <p className="mt-2.5 text-sm font-medium text-neutral-800">
              Your cart is empty
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Add dishes from recommendations or any open restaurant menu to
              start an order.
            </p>
          </div>
        )
      ) : (
        <div className="mt-4 space-y-4">
          <ul className="divide-y divide-neutral-100">
            {cart.items.map((item) => {
              const isBusy = mutatingDishId === item.dishId;
              return (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-900">
                        {item.dish.name}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {item.restaurant.name} · ₹{item.unitPrice} each
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.dish.name}`}
                      disabled={isBusy || submittingOrder}
                      onClick={() => void removeItem(item.dishId)}
                      className="rounded p-1 text-neutral-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-neutral-200 bg-neutral-50">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.dish.name}`}
                        disabled={isBusy || submittingOrder}
                        onClick={() =>
                          void updateQuantity(item.dishId, item.quantity - 1)
                        }
                        className="px-2 py-1 text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[2rem] text-center text-xs font-semibold text-neutral-900">
                        {isBusy ? (
                          <Loader2 className="mx-auto h-3 w-3 animate-spin" />
                        ) : (
                          item.quantity
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.dish.name}`}
                        disabled={isBusy || submittingOrder}
                        onClick={() =>
                          void updateQuantity(item.dishId, item.quantity + 1)
                        }
                        className="px-2 py-1 text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold text-neutral-900">
                      ₹{item.lineTotal}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-1.5 rounded-xl bg-neutral-50 p-3.5 text-xs">
            <div className="flex items-center justify-between text-neutral-600">
              <span>Subtotal (DB verified)</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex items-center justify-between text-neutral-600">
              <span>Delivery Fee</span>
              <span className="font-medium text-emerald-700">Free</span>
            </div>
            <div className="flex items-center justify-between border-t border-neutral-200 pt-2 text-sm font-bold text-neutral-950">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          <form onSubmit={handleCheckoutSubmit} className="space-y-2.5">
            <div>
              <label
                htmlFor="checkout-name"
                className="mb-1 block text-xs font-medium text-neutral-700"
              >
                Your Name (optional)
              </label>
              <input
                id="checkout-name"
                type="text"
                maxLength={100}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Aarav"
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-address"
                className="mb-1 block text-xs font-medium text-neutral-700"
              >
                Delivery Address (optional)
              </label>
              <input
                id="checkout-address"
                type="text"
                maxLength={300}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="e.g. 12th Main, Indiranagar, Bengaluru"
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-notes"
                className="mb-1 block text-xs font-medium text-neutral-700"
              >
                Kitchen Notes (optional)
              </label>
              <input
                id="checkout-notes"
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Less spicy, ring doorbell"
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingOrder || cart.hasUnavailableItems}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-500/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingOrder ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Placing Order...
                </>
              ) : (
                <>Place Order · ₹{cart.total}</>
              )}
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
