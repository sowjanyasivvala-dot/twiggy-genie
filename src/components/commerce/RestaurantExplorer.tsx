"use client";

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
  Store,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
import type {
  RestaurantMenuResponse,
  RestaurantsListResponse,
} from "@/types/commerce";

function formatPriceBand(band: number): string {
  return "₹".repeat(Math.max(1, Math.min(4, band)));
}

export function RestaurantExplorer() {
  const {
    addToCart,
    updateQuantity,
    getDishQuantity,
    mutatingDishId,
  } = useCart();

  const [city, setCity] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [search, setSearch] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [listData, setListData] = useState<RestaurantsListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<
    string | null
  >(null);
  const [menuData, setMenuData] = useState<RestaurantMenuResponse | null>(null);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [menuVegFilter, setMenuVegFilter] = useState<
    "" | "veg" | "egg" | "nonveg"
  >("");
  const [menuSearch, setMenuSearch] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRestaurants() {
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "8");
        if (city) params.set("city", city);
        if (cuisine) params.set("cuisine", cuisine);
        if (search.trim()) params.set("search", search.trim());
        if (openOnly) params.set("isOpen", "true");

        const response = await fetch(`/api/restaurants?${params.toString()}`);
        const data = (await response.json()) as
          | RestaurantsListResponse
          | { error?: string };

        if (cancelled) return;
        if (!response.ok || !("restaurants" in data)) {
          setListError(
            "error" in data && data.error
              ? data.error
              : "Failed to load restaurants."
          );
          return;
        }

        setListError(null);
        setListData(data);
      } catch {
        if (!cancelled) {
          setListError("Unable to load restaurants right now.");
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    }

    void loadRestaurants();
    return () => {
      cancelled = true;
    };
  }, [page, city, cuisine, search, openOnly]);

  useEffect(() => {
    if (!selectedRestaurantId) {
      return;
    }
    const restaurantId = selectedRestaurantId;
    let cancelled = false;

    async function loadMenu() {
      try {
        const params = new URLSearchParams();
        if (menuVegFilter) params.set("vegType", menuVegFilter);
        if (menuSearch.trim()) params.set("search", menuSearch.trim());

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
          setMenuError(
            "error" in data && data.error ? data.error : "Failed to load menu."
          );
          return;
        }
        setMenuError(null);
        setMenuData(data);
      } catch {
        if (!cancelled) {
          setMenuError("Unable to load restaurant menu.");
        }
      } finally {
        if (!cancelled) {
          setLoadingMenu(false);
        }
      }
    }

    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, [selectedRestaurantId, menuVegFilter, menuSearch]);

  if (selectedRestaurantId) {
    return (
      <section aria-label="Restaurant menu" className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setSelectedRestaurantId(null);
            setMenuData(null);
            setMenuVegFilter("");
            setMenuSearch("");
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:border-orange-300 hover:text-orange-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to all restaurants
        </button>

        {menuError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{menuError}</span>
          </div>
        )}

        {menuData && (
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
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
                  <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700">
                    {menuData.restaurant.cuisine}
                  </span>
                  <span className="text-xs font-medium text-neutral-500">
                    {formatPriceBand(menuData.restaurant.price_band)}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-bold text-neutral-950">
                  {menuData.restaurant.name}
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  {menuData.restaurant.description}
                </p>
              </div>

              <div className="text-right text-xs text-neutral-600">
                <p className="inline-flex items-center gap-1 font-semibold text-neutral-900">
                  <Star className="h-3.5 w-3.5 text-orange-500" />
                  {menuData.restaurant.rating.toFixed(1)}
                </p>
                <p className="mt-1">{menuData.restaurant.city}</p>
                <p className="text-neutral-500">
                  {menuData.restaurant.open_hours}
                </p>
              </div>
            </div>

            {!menuData.restaurant.is_open && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                This restaurant is currently closed and is not accepting orders.
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5 border-t border-neutral-100 pt-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={menuSearch}
                  onChange={(e) => {
                    setLoadingMenu(true);
                    setMenuSearch(e.target.value);
                  }}
                  placeholder="Filter dishes in this menu..."
                  className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 py-2 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["", "veg", "egg", "nonveg"] as const).map((type) => (
                  <button
                    key={type || "all"}
                    type="button"
                    onClick={() => {
                      setLoadingMenu(true);
                      setMenuVegFilter(type);
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      menuVegFilter === type
                        ? "border-orange-500 bg-orange-500 text-white"
                        : "border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-orange-300"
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
              </div>
            </div>
          </div>
        )}

        {loadingMenu ? (
          <div className="flex items-center justify-center rounded-2xl border border-neutral-200 bg-white py-12 text-xs text-neutral-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-orange-500" />
            Loading menu...
          </div>
        ) : (
          menuData && (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {menuData.dishes.map((dish) => {
                const vegStyle = VEG_BADGE_STYLES[dish.veg_type];
                const qty = getDishQuantity(dish.id);
                const isBusy = mutatingDishId === dish.id;

                return (
                  <article
                    key={dish.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs"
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
                          <h3 className="mt-2 text-sm font-semibold text-neutral-950">
                            {dish.name}
                          </h3>
                        </div>
                        <p className="text-base font-bold text-neutral-950">
                          ₹{dish.price}
                        </p>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 text-orange-500" />
                          {dish.rating.toFixed(1)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5 text-orange-500" />
                          Spice {dish.spice_level}/5
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-neutral-400" />
                          {dish.prep_minutes} min
                        </span>
                      </div>

                      {dish.allergens.length > 0 && (
                        <p className="mt-2 text-[11px] text-neutral-500">
                          Allergens: {dish.allergens.join(", ")}
                        </p>
                      )}
                    </div>

                    <div className="mt-3.5 flex items-center justify-end border-t border-neutral-100 pt-3">
                      {qty > 0 ? (
                        <div className="inline-flex items-center rounded-xl border border-orange-300 bg-orange-50">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void updateQuantity(dish.id, qty - 1)
                            }
                            className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100 disabled:opacity-40"
                            aria-label={`Decrease ${dish.name}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[2rem] text-center text-xs font-bold text-orange-900">
                            {isBusy ? (
                              <Loader2 className="mx-auto h-3 w-3 animate-spin" />
                            ) : (
                              qty
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy || !menuData.restaurant.is_open}
                            onClick={() =>
                              void updateQuantity(dish.id, qty + 1)
                            }
                            className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100 disabled:opacity-40"
                            aria-label={`Increase ${dish.name}`}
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
                          {menuData.restaurant.is_open
                            ? "Add to Cart"
                            : "Closed"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        )}
      </section>
    );
  }

  return (
    <section aria-label="Restaurant catalog" className="space-y-4">
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search restaurants by name, cuisine, or city..."
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 py-2.5 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by city"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2.5 text-xs text-neutral-800 focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="">All Cities</option>
            {listData?.filters.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by cuisine"
            value={cuisine}
            onChange={(e) => {
              setCuisine(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2.5 text-xs text-neutral-800 focus:border-orange-500 focus:bg-white focus:outline-none"
          >
            <option value="">All Cuisines</option>
            {listData?.filters.cuisines.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-neutral-600">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => {
                setOpenOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-neutral-300 text-orange-500 focus:ring-orange-500"
            />
            <span>Open restaurants only</span>
          </label>
          {listData && (
            <span>{listData.pagination.total} restaurants found</span>
          )}
        </div>
      </div>

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{listError}</span>
        </div>
      )}

      {loadingList ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-2xl border border-neutral-200 bg-white p-5"
            />
          ))}
        </div>
      ) : listData && listData.restaurants.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
          <Store className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2.5 text-sm font-semibold text-neutral-900">
            No restaurants match your filters
          </p>
        </div>
      ) : (
        listData && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {listData.restaurants.map((restaurant) => (
                <article
                  key={restaurant.id}
                  className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs transition-colors hover:border-orange-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            restaurant.is_open
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-rose-200 bg-rose-50 text-rose-800"
                          }`}
                        >
                          {restaurant.is_open ? "Open" : "Closed"}
                        </span>
                        <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                          {restaurant.cuisine}
                        </span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-800">
                        <Star className="h-3.5 w-3.5 text-orange-500" />
                        {restaurant.rating.toFixed(1)}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-base font-semibold text-neutral-950">
                      {restaurant.name}
                    </h3>

                    <p className="mt-1 line-clamp-2 text-xs text-neutral-600">
                      {restaurant.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3">
                    <div className="flex items-center gap-3 text-xs text-neutral-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                        {restaurant.city}
                      </span>
                      <span>{restaurant.dishCount} dishes</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setLoadingMenu(true);
                        setSelectedRestaurantId(restaurant.id);
                      }}
                      className="rounded-xl bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600"
                    >
                      View Menu
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {listData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">
                <span>
                  Page {listData.pagination.page} of{" "}
                  {listData.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={listData.pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      listData.pagination.page >= listData.pagination.totalPages
                    }
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
    </section>
  );
}
