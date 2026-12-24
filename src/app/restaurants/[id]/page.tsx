"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { CartPanel } from "@/components/commerce/CartPanel";
import { RestaurantMenuView } from "@/components/commerce/RestaurantMenuView";

function RestaurantDetailInner() {
  const params = useParams<{ id: string }>();
  const restaurantId = typeof params?.id === "string" ? params.id : "";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
      <div className="min-w-0">
        {restaurantId ? (
          <RestaurantMenuView restaurantId={restaurantId} />
        ) : null}
      </div>
      <div className="lg:sticky lg:top-24">
        <CartPanel />
      </div>
    </div>
  );
}

export default function RestaurantDetailPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-3xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
        }
      >
        <RestaurantDetailInner />
      </Suspense>
    </main>
  );
}
