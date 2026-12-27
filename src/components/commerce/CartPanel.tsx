"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  LogIn,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/commerce/CartProvider";
import { FoodPhoto, uiClasses } from "@/components/ui/DesignSystem";

export function CartPanel() {
  const { user, profile, loadingAuth } = useOptionalAuth();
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

  const [customerNameDraft, setCustomerNameDraft] = useState<string | null>(
    null
  );
  const [deliveryAddressDraft, setDeliveryAddressDraft] = useState<
    string | null
  >(null);
  const [notes, setNotes] = useState("");
  const [refreshingOrder, setRefreshingOrder] = useState(false);

  const customerName = customerNameDraft ?? profile?.fullName ?? "";
  const deliveryAddress = deliveryAddressDraft ?? profile?.defaultAddress ?? "";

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
      className={`p-5 ${uiClasses.cardSurface}`}
    >
      <div className="flex items-center justify-between border-b border-[#f2eae1] pb-4 dark:border-[#2e2621]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
            <ShoppingBag className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
              Your Cart
            </h2>
            <p className="text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              {cart.itemCount} {cart.itemCount === 1 ? "item" : "items"}
            </p>
          </div>
        </div>

        {cart.items.length > 0 && (
          <button
            type="button"
            disabled={mutatingDishId !== null || submittingOrder}
            onClick={() => void clearCart()}
            className="text-xs font-bold text-[#7a6d66] transition-colors hover:text-rose-600 disabled:opacity-50"
          >
            Clear cart
          </button>
        )}
      </div>

      {cartError && (
        <div
          role="alert"
          className="mt-4 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{cartError}</span>
          </div>
          <button
            type="button"
            onClick={clearCartError}
            className="shrink-0 font-bold text-rose-700 hover:underline dark:text-rose-300"
          >
            Dismiss
          </button>
        </div>
      )}

      {lastOrder && cart.items.length === 0 && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-extrabold text-emerald-950 dark:text-white">
                  Order Confirmed
                </p>
                <p className="mt-0.5 font-mono text-xs text-emerald-800 dark:text-emerald-200">
                  {lastOrder.id}
                </p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-800 dark:border-emerald-700 dark:bg-[#1b1613] dark:text-emerald-300">
              {lastOrder.status.replace(/_/g, " ")}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            <Clock className="h-3.5 w-3.5" />
            <span>Simulated ETA: {lastOrder.estimatedEtaMinutes} mins</span>
          </div>

          <ul className="mt-3 space-y-1.5 border-t border-emerald-200/80 pt-3 text-xs text-emerald-950 dark:border-emerald-800 dark:text-emerald-100">
            {lastOrder.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {item.quantity} × {item.dishName}
                </span>
                <span className="shrink-0 font-bold">₹{item.lineTotal}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between border-t border-emerald-200/80 pt-2.5 text-sm font-extrabold text-emerald-950 dark:border-emerald-800 dark:text-white">
            <span>Total Paid (Simulated)</span>
            <span>₹{lastOrder.total}</span>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <Link
              href={`/orders/${encodeURIComponent(lastOrder.id)}`}
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
            >
              Track Order
            </Link>
            <button
              type="button"
              disabled={refreshingOrder}
              onClick={() => void handleRefreshOrder()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-700 dark:bg-[#1b1613] dark:text-emerald-200"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingOrder ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={dismissLastOrder}
              className="rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-[#1b1613] dark:text-emerald-200"
            >
              New Order
            </button>
          </div>
        </div>
      )}

      {loadingCart ? (
        <div className="flex items-center justify-center py-10 text-xs font-medium text-[#7a6d66]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ea4c16]" />
          Loading cart...
        </div>
      ) : !loadingAuth && !user ? (
        !lastOrder && (
          <div className="py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
              <Lock className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
              Sign in to view your cart
            </p>
            <p className="mx-auto mt-1 max-w-[250px] text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Only authenticated users can add dishes to their cart and place
              orders.
            </p>
            <div className="mt-4 flex justify-center">
              <Link
                href="/login?next=/cart"
                className={uiClasses.primaryBtn}
              >
                <LogIn className="h-3.5 w-3.5" />
                Log In to Order
              </Link>
            </div>
          </div>
        )
      ) : cart.items.length === 0 ? (
        !lastOrder && (
          <div className="py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
              <ShoppingBag className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
              Your cart is empty
            </p>
            <p className="mx-auto mt-1 max-w-[230px] text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Add dishes from recommendations or any open restaurant menu to
              start an order.
            </p>
          </div>
        )
      ) : (
        <div className="mt-4 space-y-4">
          <ul className="divide-y divide-[#f2eae1] dark:divide-[#2e2621]">
            {cart.items.map((item) => {
              const isBusy = mutatingDishId === item.dishId;
              return (
                <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <FoodPhoto
                        dishId={item.dishId}
                        dishName={item.dish.name}
                        city={item.restaurant.city}
                        className="h-12 w-12 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#231a16] dark:text-[#faf5ef]">
                          {item.dish.name}
                        </p>
                        <p className="truncate text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
                          {item.restaurant.name} &middot; ₹{item.unitPrice} each
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.dish.name}`}
                      disabled={isBusy || submittingOrder}
                      onClick={() => void removeItem(item.dishId, item.dish.name)}
                      className="rounded-lg p-1 text-[#8b7e76] transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex h-8 items-center rounded-xl border border-[#f8b08b] bg-[#fff4ed] dark:border-[#ea4c16]/50 dark:bg-[#2c1a12]">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.dish.name}`}
                        disabled={isBusy || submittingOrder}
                        onClick={() =>
                          void updateQuantity(
                            item.dishId,
                            item.quantity - 1,
                            item.dish.name
                          )
                        }
                        className="px-2.5 py-1 text-[#c93809] hover:bg-[#ffe5d6] disabled:opacity-40 dark:text-[#ff9c73]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[2rem] text-center text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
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
                          void updateQuantity(
                            item.dishId,
                            item.quantity + 1,
                            item.dish.name
                          )
                        }
                        className="px-2.5 py-1 text-[#c93809] hover:bg-[#ffe5d6] disabled:opacity-40 dark:text-[#ff9c73]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                      ₹{item.lineTotal}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-1.5 rounded-2xl border border-[#f2eae1] bg-[#fcf8f3] p-4 text-xs dark:border-[#2e2621] dark:bg-[#14100e]">
            <div className="flex items-center justify-between text-[#6f6159] dark:text-[#a6988f]">
              <span>Subtotal (DB verified)</span>
              <span className="font-semibold">₹{cart.subtotal}</span>
            </div>
            <div className="flex items-center justify-between text-[#6f6159] dark:text-[#a6988f]">
              <span>Delivery Fee</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                Free
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#ebe2d8] pt-2 text-sm font-extrabold text-[#231a16] dark:border-[#2e2621] dark:text-[#faf5ef]">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          <form onSubmit={handleCheckoutSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="checkout-name"
                className="mb-1 block text-xs font-bold text-[#4c3e37] dark:text-[#d4c8c0]"
              >
                Your Name (optional)
              </label>
              <input
                id="checkout-name"
                type="text"
                maxLength={100}
                value={customerName}
                onChange={(e) => setCustomerNameDraft(e.target.value)}
                placeholder="e.g. Aarav"
                className={`${uiClasses.inputField} py-2 text-xs`}
              />
            </div>

            <div>
              <label
                htmlFor="checkout-address"
                className="mb-1 block text-xs font-bold text-[#4c3e37] dark:text-[#d4c8c0]"
              >
                Delivery Address (optional)
              </label>
              <input
                id="checkout-address"
                type="text"
                maxLength={300}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddressDraft(e.target.value)}
                placeholder="e.g. 12th Main, Indiranagar, Bengaluru"
                className={`${uiClasses.inputField} py-2 text-xs`}
              />
            </div>

            <div>
              <label
                htmlFor="checkout-notes"
                className="mb-1 block text-xs font-bold text-[#4c3e37] dark:text-[#d4c8c0]"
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
                className={`${uiClasses.inputField} py-2 text-xs`}
              />
            </div>

            <button
              type="submit"
              disabled={submittingOrder || cart.hasUnavailableItems}
              className={`${uiClasses.primaryBtn} w-full py-3 text-sm`}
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
