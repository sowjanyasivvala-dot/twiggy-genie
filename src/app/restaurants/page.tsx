"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RestaurantExplorer } from "@/components/commerce/RestaurantExplorer";

function RestaurantsListInner() {
  const searchParams = useSearchParams();
  return (
    <RestaurantExplorer
      initialCity={searchParams.get("city") ?? ""}
      initialCuisine={searchParams.get("cuisine") ?? ""}
      initialSearch={searchParams.get("search") ?? ""}
    />
  );
}

export default function RestaurantsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
          Restaurants &amp; Menus
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Explore 120 restaurants across 6 cities with live open/closed status
          and dietary menu filters.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
        }
      >
        <RestaurantsListInner />
      </Suspense>
    </main>
  );
}
