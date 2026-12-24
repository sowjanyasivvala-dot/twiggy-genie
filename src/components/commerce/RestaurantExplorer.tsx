"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, MapPin, Search, Star, Store } from "lucide-react";
import type { RestaurantsListResponse } from "@/types/commerce";

export interface RestaurantExplorerProps {
  initialCity?: string;
  initialCuisine?: string;
  initialSearch?: string;
}

export function RestaurantExplorer({
  initialCity = "",
  initialCuisine = "",
  initialSearch = "",
}: RestaurantExplorerProps) {
  const [city, setCity] = useState(initialCity);
  const [cuisine, setCuisine] = useState(initialCuisine);
  const [search, setSearch] = useState(initialSearch);
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [listData, setListData] = useState<RestaurantsListResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadRestaurants() {
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "12");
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

  return (
    <section aria-label="Restaurant catalog" className="space-y-5">
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs sm:p-5 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setLoadingList(true);
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search restaurants by name, cuisine, or city..."
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 py-2.5 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
          </div>

          <select
            aria-label="Filter by city"
            value={city}
            onChange={(e) => {
              setLoadingList(true);
              setCity(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2.5 text-xs text-neutral-800 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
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
              setLoadingList(true);
              setCuisine(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-neutral-300 bg-neutral-50/60 px-3 py-2.5 text-xs text-neutral-800 focus:border-orange-500 focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="">All Cuisines</option>
            {listData?.filters.cuisines.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => {
                setLoadingList(true);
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-40 animate-pulse rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900"
            />
          ))}
        </div>
      ) : listData && listData.restaurants.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center dark:border-neutral-800 dark:bg-neutral-900">
          <Store className="mx-auto h-8 w-8 text-neutral-400" />
          <p className="mt-2.5 text-sm font-semibold text-neutral-900 dark:text-white">
            No restaurants match your filters
          </p>
        </div>
      ) : (
        listData && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listData.restaurants.map((restaurant) => (
                <article
                  key={restaurant.id}
                  className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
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
                        <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                          {restaurant.cuisine}
                        </span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        <Star className="h-3.5 w-3.5 text-orange-500" />
                        {restaurant.rating.toFixed(1)}
                      </span>
                    </div>

                    <h2 className="mt-2.5 text-base font-bold text-neutral-950 dark:text-white">
                      {restaurant.name}
                    </h2>

                    <p className="mt-1 line-clamp-2 text-xs text-neutral-600 dark:text-neutral-400">
                      {restaurant.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 dark:border-neutral-800">
                    <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {restaurant.city}
                      </span>
                      <span>{restaurant.dishCount} dishes</span>
                    </div>

                    <Link
                      href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
                      className="rounded-xl bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600"
                    >
                      View Menu
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {listData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                <span>
                  Page {listData.pagination.page} of{" "}
                  {listData.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={listData.pagination.page <= 1}
                    onClick={() => {
                      setLoadingList(true);
                      setPage((p) => Math.max(1, p - 1));
                    }}
                    className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      listData.pagination.page >= listData.pagination.totalPages
                    }
                    onClick={() => {
                      setLoadingList(true);
                      setPage((p) => p + 1);
                    }}
                    className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200"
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
