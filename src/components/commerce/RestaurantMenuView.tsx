"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Clock,
  Flame,
  Lock,
  LogIn,
  MapPin,
  Search,
  Sparkles,
  ArrowLeft,
  AlertCircle,
  Utensils,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/commerce/CartProvider";
import {
  FoodPhoto,
  QuantityStepper,
  RatingBadge,
  VegIndicator,
  uiClasses,
} from "@/components/ui/DesignSystem";
import type { MenuDish, RestaurantMenuResponse } from "@/types/commerce";

function formatPriceBand(band: number): string {
  return "₹".repeat(Math.max(1, Math.min(4, band)));
}

function classifyDishCourse(dish: MenuDish): string {
  const n = dish.name.toLowerCase();
  if (
    /\b(gulab|jamun|rasmalai|custard|dessert|sweet|halwa|kheer|brownie|payasam|chikki)\b/.test(
      n
    )
  ) {
    return "Desserts";
  }
  if (
    /\b(dosa|idli|vada|upma|pongal|uttapam|poha|paratha|chaat|puri|tikki|samosa|pakoda|starter|tikka)\b/.test(
      n
    )
  ) {
    return "Starters & Tiffins";
  }
  if (/\b(biryani|pulao|rice|noodles|fried rice|combo|thali)\b/.test(n)) {
    return "Mains & Combos";
  }
  return "Chef Specials";
}

export function RestaurantMenuView({ restaurantId }: { restaurantId: string }) {
  const { user, loadingAuth } = useOptionalAuth();
  const { addToCart, updateQuantity, getDishQuantity, mutatingDishId } =
    useCart();

  const [menuData, setMenuData] = useState<RestaurantMenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vegFilter, setVegFilter] = useState<"" | "veg" | "egg" | "nonveg">("");
  const [jainOnly, setJainOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [activeCourse, setActiveCourse] = useState<string>("All");

  useEffect(() => {
    if (loadingAuth || !user) {
      return;
    }

    let cancelled = false;

    async function loadMenu() {
      try {
        const params = new URLSearchParams();
        if (vegFilter) params.set("vegType", vegFilter);
        if (jainOnly) params.set("jainFriendly", "true");
        if (search.trim()) params.set("search", search.trim());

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
          setError(
            "error" in data && data.error ? data.error : "Failed to load menu."
          );
          return;
        }
        setError(null);
        setMenuData(data);
      } catch {
        if (!cancelled) {
          setError("Unable to load restaurant menu right now.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, [restaurantId, vegFilter, jainOnly, search, loadingAuth, user]);

  if (!loadingAuth && !user) {
    const loginHref = `/login?next=${encodeURIComponent(
      `/restaurants/${encodeURIComponent(restaurantId)}`
    )}`;
    return (
      <div className="space-y-6">
        <Link href="/restaurants" className={uiClasses.secondaryBtn}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to all restaurants
        </Link>
        <section className={`p-8 text-center ${uiClasses.cardSurface}`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            Login required to view menu
          </h1>
          <p className="mt-2 text-sm text-[#6f6159] dark:text-[#a6988f]">
            Please sign in to explore dishes, customize quantities, and place an
            order.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href={loginHref} className={uiClasses.primaryBtn}>
              <LogIn className="h-4 w-4" />
              Log In to View Menu
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const courses = menuData
    ? [
        "All",
        ...Array.from(
          new Set(menuData.dishes.map((dish) => classifyDishCourse(dish)))
        ),
      ]
    : ["All"];

  const visibleDishes = menuData
    ? activeCourse === "All"
      ? menuData.dishes
      : menuData.dishes.filter(
          (dish) => classifyDishCourse(dish) === activeCourse
        )
    : [];

  return (
    <div className="space-y-6">
      <Link href="/restaurants" className={uiClasses.secondaryBtn}>
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to all restaurants
      </Link>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {menuData && (
        <div className={`overflow-hidden ${uiClasses.cardSurface}`}>
          {/* Cover image banner */}
          <FoodPhoto
            restaurantId={menuData.restaurant.id}
            cuisine={menuData.restaurant.cuisine}
            city={menuData.restaurant.city}
            className="h-44 w-full sm:h-56"
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#231a16]/85 via-[#231a16]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5 sm:p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-xs ${
                      menuData.restaurant.is_open
                        ? "bg-emerald-500 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {menuData.restaurant.is_open ? "Open Now" : "Closed"}
                  </span>
                  <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#231a16]">
                    {menuData.restaurant.cuisine}
                  </span>
                  <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-[#c93809]">
                    {formatPriceBand(menuData.restaurant.price_band)}
                  </span>
                </div>
                <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  {menuData.restaurant.name}
                </h1>
              </div>

              <div className="flex flex-col items-end gap-1 text-xs font-medium text-white/95">
                <RatingBadge rating={menuData.restaurant.rating} />
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#ff8b52]" />
                  {menuData.restaurant.city}
                </span>
                <span>{menuData.restaurant.open_hours}</span>
              </div>
            </div>
          </FoodPhoto>

          <div className="space-y-4 p-5 sm:p-6">
            <p className="text-sm leading-relaxed text-[#5c4e47] dark:text-[#d4c8c0]">
              {menuData.restaurant.description}
            </p>

            {!menuData.restaurant.is_open && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                This restaurant is currently closed and cannot accept new cart
                additions or orders.
              </div>
            )}

            {/* Search & Dietary Filters */}
            <div className="flex flex-col gap-3 border-t border-[#f2eae1] pt-4 sm:flex-row sm:items-center dark:border-[#2e2621]">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ea4c16]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setLoading(true);
                    setSearch(e.target.value);
                  }}
                  placeholder="Search dishes in this menu..."
                  className={`${uiClasses.inputField} py-2 pl-9 pr-3 text-xs`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(["", "veg", "egg", "nonveg"] as const).map((type) => (
                  <button
                    key={type || "all"}
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setVegFilter(type);
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                      vegFilter === type
                        ? "border-[#ea4c16] bg-[#ea4c16] text-white"
                        : "border-[#ebe2d8] bg-[#fcf8f3] text-[#5c4e47] hover:border-[#f8b08b] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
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

                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setJainOnly((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                    jainOnly
                      ? "border-[#ea4c16] bg-[#ea4c16] text-white"
                      : "border-[#ebe2d8] bg-[#fcf8f3] text-[#5c4e47] hover:border-[#f8b08b] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Jain-friendly
                </button>
              </div>
            </div>

            {/* Course / Category Navigation */}
            {courses.length > 2 && (
              <nav
                aria-label="Menu categories"
                className="flex items-center gap-2 overflow-x-auto border-t border-[#f2eae1] pt-3.5 dark:border-[#2e2621]"
              >
                {courses.map((course) => {
                  const selected = activeCourse === course;
                  return (
                    <button
                      key={course}
                      type="button"
                      onClick={() => setActiveCourse(course)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        selected
                          ? "bg-[#251e1c] text-white dark:bg-[#ea4c16]"
                          : "bg-[#fcf8f3] text-[#5c4e47] hover:bg-[#fff2ea] hover:text-[#c93809] dark:bg-[#231c18] dark:text-[#d4c8c0]"
                      }`}
                    >
                      {course}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white p-4 dark:border-[#2e2621] dark:bg-[#1b1613]"
            />
          ))}
        </div>
      ) : menuData && visibleDishes.length === 0 ? (
        <div className={`p-8 text-center ${uiClasses.cardSurface}`}>
          <Utensils className="mx-auto h-8 w-8 text-[#a3948a]" />
          <p className="mt-2.5 text-sm font-bold text-[#231a16] dark:text-[#faf5ef]">
            No menu dishes match your filters
          </p>
        </div>
      ) : (
        menuData && (
          <div className="grid gap-4 sm:grid-cols-2">
            {visibleDishes.map((dish) => {
              const qty = getDishQuantity(dish.id);
              const isBusy = mutatingDishId === dish.id;

              return (
                <article
                  key={dish.id}
                  className={`group flex flex-col justify-between p-4 sm:p-5 ${uiClasses.cardInteractive}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <FoodPhoto
                          dishId={dish.id}
                          dishName={dish.name}
                          cuisine={menuData.restaurant.cuisine}
                          city={menuData.restaurant.city}
                          className="h-20 w-20 shrink-0 rounded-xl"
                        />

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VegIndicator vegType={dish.veg_type} />
                            {dish.jain_friendly && (
                              <span className="rounded-full bg-[#fff2ea] px-2 py-0.5 text-[10px] font-bold text-[#c93809]">
                                Jain
                              </span>
                            )}
                          </div>
                          <h2 className="mt-1.5 text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                            {dish.name}
                          </h2>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-[#7a6d66] dark:text-[#a6988f]">
                            <RatingBadge rating={dish.rating} />
                            <span className="inline-flex items-center gap-1">
                              <Flame className="h-3.5 w-3.5 text-[#ea4c16]" />
                              {dish.spice_level}/5
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {dish.prep_minutes}m
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="shrink-0 text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                        ₹{dish.price}
                      </p>
                    </div>

                    {dish.allergens.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#7a6d66]">
                          Contains:
                        </span>
                        {dish.allergens.map((allergen) => (
                          <span
                            key={allergen}
                            className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                          >
                            {allergen}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end border-t border-[#f2eae1] pt-3 dark:border-[#2e2621]">
                    <QuantityStepper
                      itemName={dish.name}
                      quantity={qty}
                      busy={isBusy}
                      disabledAdd={!menuData.restaurant.is_open}
                      disabledLabel="Closed"
                      onAdd={() =>
                        void addToCart(dish.id, 1, { dishName: dish.name })
                      }
                      onChangeQuantity={(n) =>
                        void updateQuantity(dish.id, n, dish.name)
                      }
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
