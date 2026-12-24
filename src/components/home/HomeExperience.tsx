"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Bot,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  TrendingUp,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
import { RecommendationExplorer } from "@/components/recommendation/RecommendationExplorer";
import type {
  RestaurantSummary,
  RestaurantsListResponse,
} from "@/types/commerce";
import type {
  RecommendationItem,
  RecommendResponse,
} from "@/types/recommendation";

const FOOD_CATEGORIES = [
  { name: "South Indian", image: "/images/cat-south-indian.svg", tag: "Dosa & Idli" },
  { name: "North Indian", image: "/images/cat-north-indian.svg", tag: "Curries & Naan" },
  { name: "Biryani", image: "/images/cat-biryani.svg", tag: "Aromatic Rice" },
  { name: "Chinese", image: "/images/cat-chinese.svg", tag: "Wok & Noodles" },
  { name: "Street Food", image: "/images/cat-street-food.svg", tag: "Chaat & Pav" },
  { name: "Healthy", image: "/images/cat-healthy.svg", tag: "Fresh Bowls" },
  { name: "Desserts", image: "/images/cat-desserts.svg", tag: "Sweets & Mithai" },
  { name: "Seafood", image: "/images/cat-seafood.svg", tag: "Coastal Picks" },
] as const;

export function HomeExperience() {
  const router = useRouter();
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
    <main className="mx-auto w-full max-w-7xl space-y-14 px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-orange-200/70 bg-gradient-to-br from-orange-50 via-amber-50/70 to-white p-6 shadow-sm sm:p-10 dark:border-orange-900/40 dark:from-neutral-900 dark:via-neutral-900 dark:to-neutral-950">
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-orange-700 shadow-2xs dark:border-orange-800 dark:bg-neutral-900 dark:text-orange-300">
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              AI-Powered Food Discovery &amp; Ordering
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-neutral-950 sm:text-5xl dark:text-white">
              Your cravings. Your rules.{" "}
              <span className="text-orange-600 dark:text-orange-400">
                One conversation.
              </span>
            </h1>

            <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
              Discover 120 restaurants and 3,000 verified dishes across 6
              Indian cities. Search naturally by spice, Jain/veg rules,
              allergens, or budget—and order with backend-verified prices.
            </p>

            <form
              onSubmit={handleHeroSearchSubmit}
              className="mt-6 flex flex-col gap-2.5 sm:flex-row"
            >
              <label htmlFor="hero-food-search" className="sr-only">
                Search cravings, cuisines, or cities
              </label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  id="hero-food-search"
                  type="text"
                  value={heroSearch}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Ask AI: Spicy veg biryani under ₹250 in Hyderabad..."
                  className="w-full rounded-2xl border border-neutral-300 bg-white py-3.5 pl-10 pr-4 text-sm text-neutral-900 shadow-2xs placeholder:text-neutral-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600"
              >
                <Bot className="h-4 w-4" />
                Ask Twiggy AI
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/assistant"
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-white px-4 py-2 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-50 dark:border-orange-800 dark:bg-neutral-900 dark:text-orange-300"
              >
                Open AI Chat Assistant
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/restaurants"
                className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-orange-300 hover:text-orange-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                <Store className="h-3.5 w-3.5" />
                Browse All Restaurants
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <Image
              src="/images/hero-feast.svg"
              alt="Twiggy Genie curated Indian food platter illustration"
              width={640}
              height={480}
              priority
              className="h-auto w-full rounded-2xl border border-orange-200/70 shadow-md dark:border-neutral-800"
            />
          </div>
        </div>
      </section>

      {/* Food Categories */}
      <section aria-label="Food categories" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Explore by Cuisine
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Jump straight to verified kitchens serving your favorite category
            </p>
          </div>
          <Link
            href="/restaurants"
            className="text-xs font-semibold text-orange-600 hover:underline"
          >
            View all cuisines &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {FOOD_CATEGORIES.map((category) => (
            <Link
              key={category.name}
              href={`/restaurants?cuisine=${encodeURIComponent(category.name)}`}
              className="group flex flex-col items-center rounded-2xl border border-neutral-200 bg-white p-3 text-center shadow-2xs transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
            >
              <Image
                src={category.image}
                alt={category.name}
                width={160}
                height={120}
                className="h-16 w-20 rounded-xl object-cover"
              />
              <span className="mt-2.5 text-xs font-semibold text-neutral-900 group-hover:text-orange-600 dark:text-white">
                {category.name}
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {category.tag}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Restaurants */}
      <section aria-label="Popular restaurants" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Popular Open Restaurants
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Live availability and ratings from our PostgreSQL catalog
            </p>
          </div>
          <Link
            href="/restaurants"
            className="text-xs font-semibold text-orange-600 hover:underline"
          >
            See all 120 restaurants &rarr;
          </Link>
        </div>

        {restaurantsError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {restaurantsError}
          </p>
        )}

        {loadingRestaurants ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-40 animate-pulse rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popularRestaurants.map((restaurant) => (
              <Link
                key={restaurant.id}
                href={`/restaurants/${encodeURIComponent(restaurant.id)}`}
                className="group flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Open &middot; {restaurant.open_hours}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      <Star className="h-3.5 w-3.5 text-orange-500" />
                      {restaurant.rating.toFixed(1)}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-neutral-950 group-hover:text-orange-600 dark:text-white">
                    {restaurant.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-neutral-600 dark:text-neutral-400">
                    {restaurant.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {restaurant.city} &middot; {restaurant.cuisine}
                  </span>
                  <span className="font-semibold text-orange-600">
                    View Menu &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Trending Dishes */}
      <section aria-label="Trending dishes" className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-orange-500" />
            <div>
              <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Trending Dishes
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Top-rated picks from open restaurants ready for one-click add
              </p>
            </div>
          </div>
        </div>

        {trendingError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {trendingError}
          </p>
        )}

        {loadingTrending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trendingDishes.map((item) => {
              const vegStyle = VEG_BADGE_STYLES[item.dish.veg_type];
              const qty = getDishQuantity(item.dish.id);
              const isBusy = mutatingDishId === item.dish.id;

              return (
                <article
                  key={item.dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xs transition-colors hover:border-orange-300 dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${vegStyle.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${vegStyle.dotClass}`}
                          />
                          {vegStyle.label}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-neutral-950 dark:text-white">
                          {item.dish.name}
                        </h3>
                        <Link
                          href={`/restaurants/${encodeURIComponent(item.restaurant.id)}`}
                          className="text-xs font-medium text-neutral-600 hover:text-orange-600 dark:text-neutral-400"
                        >
                          {item.restaurant.name} &middot; {item.restaurant.city}
                        </Link>
                      </div>
                      <p className="text-lg font-bold text-neutral-950 dark:text-white">
                        ₹{item.dish.price}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-orange-500" />
                        {item.dish.rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Flame className="h-3.5 w-3.5 text-orange-500" />
                        Spice {item.dish.spice_level}/5
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {item.dish.prep_minutes} min
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end border-t border-neutral-100 pt-3 dark:border-neutral-800">
                    {qty > 0 ? (
                      <div className="inline-flex items-center rounded-xl border border-orange-300 bg-orange-50">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateQuantity(item.dish.id, qty - 1)}
                          aria-label={`Decrease ${item.dish.name}`}
                          className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[2rem] text-center text-xs font-bold text-orange-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void updateQuantity(item.dish.id, qty + 1)}
                          aria-label={`Increase ${item.dish.name}`}
                          className="px-2.5 py-1.5 text-orange-700 hover:bg-orange-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void addToCart(item.dish.id, 1)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Add to Cart
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Personalized Recommendations */}
      <section aria-label="Personalized recommendations" className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Personalized Food Finder
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Describe your exact dietary rules, spice preference, or budget for
            instant ranked matches
          </p>
        </div>

        <RecommendationExplorer />
      </section>
    </main>
  );
}
