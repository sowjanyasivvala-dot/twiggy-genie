"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  Star,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
import type { RestaurantMenuResponse } from "@/types/commerce";

function formatPriceBand(band: number): string {
  return "₹".repeat(Math.max(1, Math.min(4, band)));
}

export function RestaurantMenuView({ restaurantId }: { restaurantId: string }) {
  const { addToCart, updateQuantity, getDishQuantity, mutatingDishId } =
    useCart();

  const [menuData, setMenuData] = useState<RestaurantMenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vegFilter, setVegFilter] = useState<"" | "veg" | "egg" | "nonveg">("");
  const [jainOnly, setJainOnly] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadMenu() {
      try {
        const params = new URLSearchParams();
        if (vegFilter) params.set("vegType", vegFilter);
        if (jainOnly) params.set("jainFriendly", "true");
        if (search.trim()) params.set("search", search.trim());

        const qs = params.toString();
        const url = `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${
          qs ? `?${qs}` : ""
        }`;

        const response = await fetch(url);
        const data = (await response.json()) as
          | RestaurantMenuResponse
          | { error?: string };

        if (cancelled) return;
        if (!response.ok || !("dishes" in data)) {
          setError(
            "error" in data && data.error ? data.error : "Failed to load menu."
          );
          return;
        }
        setError(null);
        setMenuData(data);
      } catch {
        if (!cancelled) {
          setError("Unable to load restaurant menu right now.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, [restaurantId, vegFilter, jainOnly, search]);

  return (
    <div className="space-y-6">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-orange-300 hover:text-orange-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to all restaurants
      </Link>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {menuData && (
        <div className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    menuData.restaurant.is_open
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {menuData.restaurant.is_open ? "Open Now" : "Closed"}
                </span>
                <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  {menuData.restaurant.cuisine}
                </span>
                <span className="text-xs font-semibold text-neutral-500">
                  {formatPriceBand(menuData.restaurant.price_band)}
                </span>
              </div>
              <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                {menuData.restaurant.name}
              </h1>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {menuData.restaurant.description}
              </p>
            </div>

            <div className="text-right text-xs text-neutral-600 dark:text-neutral-400">
              <p className="inline-flex items-center gap-1 text-sm font-bold text-neutral-950 dark:text-white">
                <Star className="h-4 w-4 text-orange-500" />
                {menuData.restaurant.rating.toFixed(1)}
              </p>
              <p className="mt-1 flex items-center justify-end gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {menuData.restaurant.city}
              </p>
              <p>{menuData.restaurant.open_hours}</p>
            </div>
          </div>

          {!menuData.restaurant.is_open && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              This restaurant is currently closed and cannot accept new cart
              additions or orders.
            </div>
          )}

          <div className="mt-5 flex flex-col gap-3 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center dark:border-neutral-800">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setLoading(true);
                  setSearch(e.target.value);
                }}
                placeholder="Search dishes in this menu..."
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 py-2 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["", "veg", "egg", "nonveg"] as const).map((type) => (
                <button
                  key={type || "all"}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setVegFilter(type);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    vegFilter === type
                      ? "border-orange-500 bg-orange-500 text-white"
                      : "border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-orange-300 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  }`}
                >
                  {type === ""
                    ? "All"
                    : type === "veg"
                      ? "Veg"
                      : type === "egg"
                        ? "Egg"
                        : "Non-veg"}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setJainOnly((v) => !v);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  jainOnly
                    ? "border-orange-500 bg-orange-500 text-white"
                    : "border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-orange-300 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                }`}
              >
                Jain-friendly
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
            />
          ))}
        </div>
      ) : (
        menuData && (
          <div className="grid gap-4 sm:grid-cols-2">
            {menuData.dishes.map((dish) => {
              const vegStyle = VEG_BADGE_STYLES[dish.veg_type];
              const qty = getDishQuantity(dish.id);
              const isBusy = mutatingDishId === dish.id;

              return (
                <article
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xs dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${vegStyle.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${vegStyle.dotClass}`}
                            />
                            {vegStyle.label}
                          </span>
                          {dish.jain_friendly && (
                            <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700">
                              Jain
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-base font-semibold text-neutral-950 dark:text-white">
                          {dish.name}
                        </h2>
                      </div>
                      <p className="text-lg font-bold text-neutral-950 dark:text-white">
                        ₹{dish.price}
                      </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-orange-500" />
                        {dish.rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3.5 w-3.5 text-orange-500" />
                        Spice {dish.spice_level}/5
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {dish.prep_minutes} min
                      </span>
                    </div>

                    {dish.allergens.length > 0 && (
                      <p className="mt-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        Allergens: {dish.allergens.join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end border-t border-neutral-100 pt-3 dark:border-neutral-800">
                    {qty > 0 ? (
                      <div className="inline-flex items-center rounded-xl border border-orange-300 bg-orange-50">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateQuantity(dish.id, qty - 1)}
                          aria-label={`Decrease ${dish.name}`}
                          className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[2rem] text-center text-xs font-bold text-orange-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy || !menuData.restaurant.is_open}
                          onClick={() => void updateQuantity(dish.id, qty + 1)}
                          aria-label={`Increase ${dish.name}`}
                          className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || !menuData.restaurant.is_open}
                        onClick={() => void addToCart(dish.id, 1)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        {menuData.restaurant.is_open ? "Add to Cart" : "Closed"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
