"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  Bot,
  Clock,
  Flame,
  MapPin,
  Search,
  Sparkles,
  Store,
  TrendingUp,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/commerce/CartProvider";
import { RecommendationExplorer } from "@/components/recommendation/RecommendationExplorer";
import {
  FoodPhoto,
  QuantityStepper,
  RatingBadge,
  VegIndicator,
  uiClasses,
} from "@/components/ui/DesignSystem";
import { CUISINE_SHOWCASE } from "@/lib/food-media";
import type {
  RestaurantSummary,
  RestaurantsListResponse,
} from "@/types/commerce";
import type {
  RecommendationItem,
  RecommendResponse,
} from "@/types/recommendation";

const HERO_SUGGESTIONS = [
  "Spicy veg under ₹250",
  "Biryani in Hyderabad",
  "Affordable breakfast in Bengaluru",
] as const;

function formatPriceBand(band: number): string {
  return "₹".repeat(Math.max(1, Math.min(4, band)));
}

export function HomeExperience() {
  const router = useRouter();
  const { user, loadingAuth } = useOptionalAuth();
  const { addToCart, updateQuantity, getDishQuantity, mutatingDishId } =
    useCart();

  const [heroSearch, setHeroSearch] = useState("");
  const [popularRestaurants, setPopularRestaurants] = useState<
    RestaurantSummary[]
  >([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [restaurantsError, setRestaurantsError] = useState<string | null>(null);

  const [trendingDishes, setTrendingDishes] = useState<RecommendationItem[]>(
    []
  );
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadHighlights() {
      try {
        const [restRes, recRes] = await Promise.all([
          fetch("/api/restaurants?isOpen=true&limit=6"),
          fetch("/api/recommend", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: "top rated popular dishes under 400",
              limit: 6,
            }),
          }),
        ]);

        if (cancelled) return;

        if (restRes.ok) {
          const restData = (await restRes.json()) as RestaurantsListResponse;
          setPopularRestaurants(restData.restaurants ?? []);
          setRestaurantsError(null);
        } else {
          setRestaurantsError("Could not load popular restaurants.");
        }

        if (recRes.ok) {
          const recData = (await recRes.json()) as RecommendResponse;
          setTrendingDishes(recData.recommendations ?? []);
          setTrendingError(null);
        } else {
          setTrendingError("Could not load trending dishes.");
        }
      } catch {
        if (!cancelled) {
          setRestaurantsError("Unable to load featured restaurants right now.");
          setTrendingError("Unable to load trending dishes right now.");
        }
      } finally {
        if (!cancelled) {
          setLoadingRestaurants(false);
          setLoadingTrending(false);
        }
      }
    }

    void loadHighlights();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleHeroSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = heroSearch.trim();
    if (!trimmed) {
      router.push("/assistant");
      return;
    }
    router.push(`/assistant?q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-14 px-4 py-7 sm:px-6 sm:py-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-[30px] border border-[#f2d6be] bg-gradient-to-br from-[#fff2e0] via-[#ffe6c9] to-[#fff9f2] shadow-[0_18px_42px_rgba(145,64,13,0.1)] dark:border-[#3c2a1e] dark:from-[#261a12] dark:via-[#1d1510] dark:to-[#16120f]">
        <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] lg:p-12">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#f4cdb0] bg-white/85 px-3.5 py-1.5 text-xs font-bold text-[#c93809] shadow-2xs backdrop-blur-xs dark:border-[#4b3120] dark:bg-[#231c18]/90 dark:text-[#ff9c73]">
              <Sparkles className="h-3.5 w-3.5 text-[#ea4c16]" />
              AI-Powered Food Discovery &amp; Ordering
            </div>

            <h1 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-[-0.045em] text-[#231a16] sm:text-5xl dark:text-[#faf5ef]">
              Your cravings. Your rules.{" "}
              <span className="text-[#ea4c16]">One conversation.</span>
            </h1>

            <p className="mt-3.5 max-w-2xl text-sm font-medium leading-relaxed text-[#665246] sm:text-base dark:text-[#d4c8c0]">
              Discover 120 verified restaurants and 3,000 dishes across 6
              Indian cities. Filter naturally by spice, Jain/veg rules,
              allergens, or budget—and order with backend-verified prices.
            </p>

            <form
              onSubmit={handleHeroSearchSubmit}
              className="mt-6 flex items-center gap-3 rounded-2xl border border-[#f4d5be] bg-white p-2 pl-4 shadow-[0_8px_24px_rgba(145,64,13,0.12)] focus-within:border-[#ea4c16] dark:border-[#3e2f26] dark:bg-[#1b1613]"
            >
              <label htmlFor="hero-food-search" className="sr-only">
                Search cravings, cuisines, or cities
              </label>
              <Search className="h-4 w-4 shrink-0 text-[#ea4c16]" />
              <input
                id="hero-food-search"
                type="text"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Ask AI: Spicy veg biryani under ₹250 in Hyderabad..."
                className="min-w-0 flex-1 bg-transparent py-2 text-sm font-medium text-[#231a16] placeholder:text-[#8b7e76] focus:outline-none dark:text-[#faf5ef]"
              />
              <button
                type="submit"
                aria-label="Ask Twiggy AI"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#ea4c16] px-4 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#c93809] active:scale-[0.98] sm:px-5"
              >
                <span className="hidden sm:inline">Ask Twiggy AI</span>
                <ArrowUp className="h-4 w-4 rotate-45 sm:hidden" />
                <Bot className="hidden h-4 w-4 sm:inline" />
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {HERO_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() =>
                    router.push(
                      `/assistant?q=${encodeURIComponent(suggestion)}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#efd2b9] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-[#513627] transition-colors hover:border-[#ffa87d] hover:bg-white hover:text-[#c93809] dark:border-[#3e2f26] dark:bg-[#231c18]/80 dark:text-[#d4c8c0]"
                >
                  <Sparkles className="h-3 w-3 text-[#ea4c16]" />
                  {suggestion}
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/assistant" className={uiClasses.primaryBtn}>
                Open AI Chat Assistant
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/restaurants" className={uiClasses.secondaryBtn}>
                <Store className="h-3.5 w-3.5" />
                Browse All Restaurants
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="overflow-hidden rounded-3xl border border-[#f2d6be] bg-white/70 p-2 shadow-[0_14px_34px_rgba(82,41,16,0.12)] dark:border-[#3c2a1e] dark:bg-[#1b1613]">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                <Image
                  src="/images/hero-feast-photo.jpg"
                  alt="Twiggy Genie curated Indian food platter photography"
                  width={960}
                  height={720}
                  priority
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between rounded-xl border border-white/50 bg-white/90 px-3.5 py-2 text-xs shadow-sm backdrop-blur-md dark:border-[#3e2f26] dark:bg-[#1b1613]/90">
                  <span className="font-bold text-[#231a16] dark:text-[#faf5ef]">
                    Live PostgreSQL Catalog
                  </span>
                  <span className="font-extrabold text-[#ea4c16]">
                    120 Kitchens · 3,000 Dishes
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Food Categories */}
      <section aria-label="Food categories" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] dark:text-[#faf5ef]">
              Explore by Cuisine
            </h2>
            <p className="mt-1 text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Jump straight to verified kitchens serving your favorite category
            </p>
          </div>
          <Link
            href="/restaurants"
            className="text-xs font-extrabold text-[#c93809] transition-colors hover:text-[#ea4c16] hover:underline"
          >
            View all cuisines &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
          {CUISINE_SHOWCASE.map((category) => (
            <Link
              key={category.name}
              href={`/restaurants?cuisine=${encodeURIComponent(category.name)}`}
              className={`group flex flex-col overflow-hidden p-2.5 text-center ${uiClasses.cardInteractive}`}
            >
              <FoodPhoto
                cuisine={category.name}
                className="aspect-[4/3] w-full rounded-xl"
              />
              <span className="mt-2.5 text-xs font-extrabold text-[#231a16] transition-colors group-hover:text-[#ea4c16] dark:text-[#faf5ef]">
                {category.name}
              </span>
              <span className="text-[11px] font-medium text-[#7a6d66] dark:text-[#9e9189]">
                {category.tag}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Open Restaurants */}
      <section aria-label="Popular restaurants" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] dark:text-[#faf5ef]">
              Popular Open Restaurants
            </h2>
            <p className="mt-1 text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Live availability and ratings from our PostgreSQL catalog
            </p>
          </div>
          <Link
            href="/restaurants"
            className="text-xs font-extrabold text-[#c93809] transition-colors hover:text-[#ea4c16] hover:underline"
          >
            See all 120 restaurants &rarr;
          </Link>
        </div>

        {restaurantsError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {restaurantsError}
          </p>
        )}

        {loadingRestaurants ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {popularRestaurants.map((restaurant) => {
              const menuTarget = `/restaurants/${encodeURIComponent(restaurant.id)}`;
              const menuHref =
                !loadingAuth && !user
                  ? `/login?next=${encodeURIComponent(menuTarget)}`
                  : menuTarget;

              return (
                <Link
                  key={restaurant.id}
                  href={menuHref}
                  className={`group flex flex-col overflow-hidden ${uiClasses.cardInteractive}`}
                >
                  <FoodPhoto
                    restaurantId={restaurant.id}
                    cuisine={restaurant.cuisine}
                    city={restaurant.city}
                    className="aspect-[16/9] w-full"
                  >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />
                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-xs">
                    Open &middot; {restaurant.open_hours}
                  </span>
                  <span className="absolute bottom-3 left-3 rounded-lg bg-[#231a16]/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                    {restaurant.cuisine} &middot;{" "}
                    {formatPriceBand(restaurant.price_band)}
                  </span>
                </FoodPhoto>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold tracking-tight text-[#231a16] transition-colors group-hover:text-[#ea4c16] dark:text-[#faf5ef]">
                        {restaurant.name}
                      </h3>
                      <RatingBadge rating={restaurant.rating} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-relaxed text-[#6f6159] dark:text-[#a6988f]">
                      {restaurant.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#f2eae1] pt-3 text-xs dark:border-[#2e2621]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#7a6d66] dark:text-[#9e9189]">
                      <MapPin className="h-3.5 w-3.5 text-[#ea4c16]" />
                      {restaurant.city} &middot; {restaurant.dishCount} dishes
                    </span>
                    <span className="font-extrabold text-[#c93809] dark:text-[#ff9c73]">
                      View Menu &rarr;
                    </span>
                  </div>
                </div>
              </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Trending Dishes */}
      <section aria-label="Trending dishes" className="space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] dark:text-[#faf5ef]">
              Trending Dishes
            </h2>
            <p className="text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
              Top-rated picks from open restaurants ready for one-click add
            </p>
          </div>
        </div>

        {trendingError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {trendingError}
          </p>
        )}

        {loadingTrending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-80 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {trendingDishes.map((item) => {
              const qty = getDishQuantity(item.dish.id);
              const isBusy = mutatingDishId === item.dish.id;
              const restTarget = `/restaurants/${encodeURIComponent(item.restaurant.id)}`;
              const restHref =
                !loadingAuth && !user
                  ? `/login?next=${encodeURIComponent(restTarget)}`
                  : restTarget;

              return (
                <article
                  key={item.dish.id}
                  className={`group flex flex-col overflow-hidden ${uiClasses.cardInteractive}`}
                >
                  <FoodPhoto
                    dishId={item.dish.id}
                    dishName={item.dish.name}
                    cuisine={item.restaurant.cuisine}
                    city={item.restaurant.city}
                    className="aspect-[16/9] w-full"
                  >
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#231a16] shadow-xs">
                      <Clock className="h-3 w-3 text-[#ea4c16]" />
                      {item.dish.prep_minutes} min
                    </span>
                  </FoodPhoto>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <VegIndicator vegType={item.dish.veg_type} />
                          {item.dish.jain_friendly && (
                            <span className="rounded-full bg-[#fff2ea] px-2 py-0.5 text-[10px] font-bold text-[#c93809]">
                              Jain
                            </span>
                          )}
                        </div>
                        <RatingBadge rating={item.dish.rating} />
                      </div>

                      <h3 className="mt-2.5 text-base font-extrabold tracking-tight text-[#231a16] dark:text-[#faf5ef]">
                        {item.dish.name}
                      </h3>
                      <Link
                        href={restHref}
                        className="mt-0.5 block text-xs font-medium text-[#7a6d66] hover:text-[#ea4c16] dark:text-[#9e9189]"
                      >
                        {item.restaurant.name} &middot; {item.restaurant.city}
                      </Link>

                      <div className="mt-2.5 flex items-center gap-3 text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5 text-[#ea4c16]" />
                          Spice {item.dish.spice_level}/5
                        </span>
                        <span>&middot; {item.restaurant.cuisine}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#f2eae1] pt-3.5 dark:border-[#2e2621]">
                      <p className="text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                        ₹{item.dish.price}
                      </p>

                      <QuantityStepper
                        itemName={item.dish.name}
                        quantity={qty}
                        busy={isBusy}
                        disabledAdd={!item.restaurant.is_open}
                        onAdd={() =>
                          void addToCart(item.dish.id, 1, {
                            dishName: item.dish.name,
                          })
                        }
                        onChangeQuantity={(next) =>
                          void updateQuantity(item.dish.id, next, item.dish.name)
                        }
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Personalized Recommendations */}
      <section aria-label="Personalized recommendations" className="space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] dark:text-[#faf5ef]">
            Personalized Food Finder
          </h2>
          <p className="mt-1 text-xs font-medium text-[#7a6d66] dark:text-[#9e9189]">
            Describe your exact dietary rules, spice preference, or budget for
            instant ranked matches
          </p>
        </div>

        <RecommendationExplorer />
      </section>
    </main>
  );
}
