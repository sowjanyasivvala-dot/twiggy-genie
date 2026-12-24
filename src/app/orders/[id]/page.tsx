"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { OrderTracker } from "@/components/commerce/OrderTracker";

function OrderDetailInner() {
  const params = useParams<{ id: string }>();
  const orderId = typeof params?.id === "string" ? params.id : "";
  return orderId ? <OrderTracker orderId={orderId} /> : null;
}

export default function OrderDetailPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <div className="h-72 animate-pulse rounded-3xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" />
        }
      >
        <OrderDetailInner />
      </Suspense>
    </main>
  );
}
