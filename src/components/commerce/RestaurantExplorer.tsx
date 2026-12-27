"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, Lock, MapPin, Search, Store } from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import {
  FoodPhoto,
  RatingBadge,
  uiClasses,
} from "@/components/ui/DesignSystem";
import type { RestaurantsListResponse } from "@/types/commerce";

export interface RestaurantExplorerProps {
  initialCity?: string;
  initialCuisine?: string;
  initialSearch?: string;
}

function formatPriceBand(band: number): string {
  return "₹".repeat(Math.max(1, Math.min(4, band)));
}

export function RestaurantExplorer({
  initialCity = "",
  initialCuisine = "",
  initialSearch = "",
}: RestaurantExplorerProps) {
  const { user, loadingAuth } = useOptionalAuth();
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
    <section aria-label="Restaurant catalog" className="space-y-6">
      <div className={`p-4 sm:p-5 ${uiClasses.cardSurface}`}>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ea4c16]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setLoadingList(true);
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search restaurants by name, cuisine, or city..."
              className={`${uiClasses.inputField} py-2.5 pl-9 pr-3 text-xs`}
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
            className={`${uiClasses.inputField} py-2.5 text-xs`}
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
            className={`${uiClasses.inputField} py-2.5 text-xs`}
          >
            <option value="">All Cuisines</option>
            {listData?.filters.cuisines.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#6f6159] dark:text-[#a6988f]">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => {
                setLoadingList(true);
                setOpenOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-[#dcd2c8] accent-[#ea4c16]"
            />
            <span>Open restaurants only</span>
          </label>
          {listData && (
            <span className="font-bold text-[#231a16] dark:text-[#faf5ef]">
              {listData.pagination.total} restaurants found
            </span>
          )}
        </div>
      </div>

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{listError}</span>
        </div>
      )}

      {loadingList ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-72 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]"
            />
          ))}
        </div>
      ) : listData && listData.restaurants.length === 0 ? (
        <div className={`p-10 text-center ${uiClasses.cardSurface}`}>
          <Store className="mx-auto h-9 w-9 text-[#a3948a]" />
          <p className="mt-3 text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            No restaurants match your filters
          </p>
          <p className="mt-1 text-xs text-[#7a6d66]">
            Try clearing city, cuisine, or open-only filters to browse all 120
            kitchens.
          </p>
        </div>
      ) : (
        listData && (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {listData.restaurants.map((restaurant) => {
                const menuTarget = `/restaurants/${encodeURIComponent(restaurant.id)}`;
                const menuHref =
                  !loadingAuth && !user
                    ? `/login?next=${encodeURIComponent(menuTarget)}`
                    : menuTarget;

                return (
                  <article
                    key={restaurant.id}
                    className={`group flex flex-col overflow-hidden ${uiClasses.cardInteractive}`}
                  >
                    <FoodPhoto
                      restaurantId={restaurant.id}
                      cuisine={restaurant.cuisine}
                      city={restaurant.city}
                      className="aspect-[16/9] w-full"
                    >
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />
                      <span
                        className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-xs ${
                          restaurant.is_open
                            ? "bg-white/95 text-emerald-800"
                            : "bg-rose-600/95 text-white"
                        }`}
                      >
                        {restaurant.is_open ? "Open" : "Closed"}
                      </span>
                      <span className="absolute bottom-3 left-3 rounded-lg bg-[#231a16]/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                        {restaurant.cuisine} &middot;{" "}
                        {formatPriceBand(restaurant.price_band)}
                      </span>
                    </FoodPhoto>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-extrabold tracking-tight text-[#231a16] dark:text-[#faf5ef]">
                            {restaurant.name}
                          </h2>
                          <RatingBadge rating={restaurant.rating} />
                        </div>

                        <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-relaxed text-[#6f6159] dark:text-[#a6988f]">
                          {restaurant.description}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#f2eae1] pt-3.5 dark:border-[#2e2621]">
                        <div className="flex items-center gap-2 text-xs font-medium text-[#7a6d66] dark:text-[#a6988f]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#ea4c16]" />
                            {restaurant.city}
                          </span>
                          <span>&middot; {restaurant.dishCount} dishes</span>
                        </div>

                        <Link
                          href={menuHref}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#ea4c16] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#c93809]"
                        >
                          {!loadingAuth && !user && (
                            <Lock className="h-3 w-3" aria-hidden="true" />
                          )}
                          View Menu
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {listData.pagination.totalPages > 1 && (
              <div
                className={`flex items-center justify-between px-4 py-3 text-xs text-[#5c4e47] dark:text-[#d4c8c0] ${uiClasses.cardSurface}`}
              >
                <span className="font-bold">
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
                    className={uiClasses.secondaryBtn}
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
                    className={uiClasses.secondaryBtn}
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
