"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loader2, Lock, LogIn } from "lucide-react";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { CartPanel } from "@/components/commerce/CartPanel";
import { RestaurantMenuView } from "@/components/commerce/RestaurantMenuView";
import { uiClasses } from "@/components/ui/DesignSystem";

function RestaurantDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loadingAuth } = useOptionalAuth();
  const restaurantId = typeof params?.id === "string" ? params.id : "";
  const returnPath = restaurantId
    ? `/restaurants/${encodeURIComponent(restaurantId)}`
    : "/restaurants";
  const loginRedirectUrl = `/login?next=${encodeURIComponent(returnPath)}`;

  useEffect(() => {
    if (!loadingAuth && !user && restaurantId) {
      router.replace(loginRedirectUrl);
    }
  }, [loadingAuth, user, restaurantId, loginRedirectUrl, router]);

  if (loadingAuth) {
    return (
      <div className="flex h-64 items-center justify-center rounded-3xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]">
        <Loader2 className="h-6 w-6 animate-spin text-[#ea4c16]" />
      </div>
    );
  }

  if (!user) {
    return (
      <section
        aria-label="Login required to access menu"
        className={`mx-auto max-w-lg p-7 text-center ${uiClasses.cardSurface}`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold tracking-[-0.03em] text-[#231a16] dark:text-[#faf5ef]">
          Sign in to view this restaurant&apos;s menu
        </h1>
        <p className="mt-2 text-sm text-[#6f6159] dark:text-[#a6988f]">
          Only authenticated users can open restaurant menus and add dishes to
          their cart. Redirecting you to login…
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link href={loginRedirectUrl} className={uiClasses.primaryBtn}>
            <LogIn className="h-4 w-4" />
            Log In to View Menu
          </Link>
          <Link href="/restaurants" className={uiClasses.secondaryBtn}>
            Back to Restaurants
          </Link>
        </div>
      </section>
    );
  }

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
