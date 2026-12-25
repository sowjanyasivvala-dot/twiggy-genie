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
        <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
          Restaurants &amp; Menus
        </h1>
        <p className="mt-1 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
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
