"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  Utensils,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import {
  FoodPhoto,
  QuantityStepper,
  RatingBadge,
  VegIndicator,
  uiClasses,
} from "@/components/ui/DesignSystem";
import type { RecommendResponse } from "@/types/recommendation";

const EXAMPLE_QUERIES = [
  "I want spicy vegetarian food.",
  "Suggest affordable breakfast in Bengaluru.",
  "Find the best biryani under ₹250.",
  "I want something sweet.",
  "Recommend healthy dinner options.",
  "Suggest South Indian food for two people.",
] as const;

function buildPreferencePills(
  prefs: RecommendResponse["extractedPreferences"]
): string[] {
  const pills: string[] = [];
  if (prefs.city) pills.push(`City: ${prefs.city}`);
  if (prefs.cuisines.length > 0)
    pills.push(`Cuisine: ${prefs.cuisines.join(", ")}`);
  if (prefs.jainFriendly) {
    pills.push("Diet: Jain");
  } else if (prefs.vegType) {
    pills.push(
      `Diet: ${prefs.vegType === "veg" ? "Vegetarian" : prefs.vegType === "egg" ? "Egg" : "Non-veg"}`
    );
  }
  if (prefs.maxBudget !== null) pills.push(`Budget: Under ₹${prefs.maxBudget}`);
  else if (prefs.budgetTier === "affordable") pills.push("Budget: Affordable");
  if (prefs.spicePreference) {
    pills.push(`Spice: ${prefs.spicePreference.replace("_", " ")}`);
  }
  if (prefs.mealType) pills.push(`Meal: ${prefs.mealType}`);
  if (prefs.partySize && prefs.partySize > 1) {
    pills.push(`Party: ${prefs.partySize} people`);
  }
  if (prefs.excludedAllergens.length > 0) {
    pills.push(`Avoid: ${prefs.excludedAllergens.join(", ")}`);
  }
  return pills;
}

export function RecommendationExplorer() {
  const { addToCart, updateQuantity, getDishQuantity, mutatingDishId } =
    useCart();
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchRecommendations(searchQuery: string, page = 1) {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setError("Please enter what you are craving before searching.");
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    setActiveQuery(trimmed);

    try {
      const response = await fetch("/api/recommend", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: trimmed,
          page,
          limit: 8,
        }),
      });

      const data = (await response.json()) as
        | RecommendResponse
        | { error?: string };

      if (!response.ok) {
        const message =
          "error" in data && typeof data.error === "string"
            ? data.error
            : "Failed to fetch recommendations.";
        setError(message);
        setResult(null);
        return;
      }

      setResult(data as RecommendResponse);
    } catch {
      setError(
        "Unable to reach the recommendation service. Check your connection and try again."
      );
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchRecommendations(query, 1);
  }

  function handleExampleClick(example: string) {
    setQuery(example);
    void fetchRecommendations(example, 1);
  }

  const preferencePills = result
    ? buildPreferencePills(result.extractedPreferences)
    : [];

  return (
    <section aria-label="Food recommendation engine" className="space-y-6">
      <div className={`p-5 sm:p-6 ${uiClasses.cardSurface}`}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="craving-query" className="sr-only">
            Describe what you want to eat
          </label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ea4c16]" />
            <input
              id="craving-query"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try: Suggest spicy vegetarian breakfast under 150 in Bengaluru"
              maxLength={500}
              className={`${uiClasses.inputField} py-3 pl-10 pr-4`}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className={`${uiClasses.primaryBtn} px-6 py-3 text-sm`}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Recommend
              </>
            )}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#7a6d66] dark:text-[#9e9189]">
            Try asking:
          </span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              disabled={loading}
              onClick={() => handleExampleClick(example)}
              className="rounded-full border border-[#ebe2d8] bg-[#fcf8f3] px-3 py-1.5 text-xs font-semibold text-[#5c4e47] transition-colors hover:border-[#f8b08b] hover:bg-[#fff2ea] hover:text-[#c93809] disabled:opacity-50 dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Could not load recommendations</p>
              <p className="mt-0.5 text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          </div>
          {activeQuery && (
            <button
              type="button"
              onClick={() => void fetchRecommendations(activeQuery, 1)}
              className="shrink-0 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {loading && (
        <div aria-live="polite" className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white p-5 dark:border-[#2e2621] dark:bg-[#1b1613]"
            >
              <div className="h-4 w-2/3 rounded bg-[#f2eae1] dark:bg-[#2e2621]" />
              <div className="mt-3 h-3 w-1/2 rounded bg-[#fcf8f3] dark:bg-[#231c18]" />
              <div className="mt-6 h-3 w-full rounded bg-[#fcf8f3] dark:bg-[#231c18]" />
            </div>
          ))}
        </div>
      )}

      {!loading && result && (
        <div className="space-y-5">
          <div className={`p-4 sm:p-5 ${uiClasses.cardSurface}`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#231a16] dark:text-[#faf5ef]">
                <ChefHat className="h-4 w-4 text-[#ea4c16]" />
                <span>
                  Intent:{" "}
                  <span className="text-[#ea4c16]">
                    {result.parsedIntent.label.replace(/_/g, " ")}
                  </span>
                </span>
              </div>
              <span className="text-xs font-semibold text-[#7a6d66] dark:text-[#9e9189]">
                Showing {result.recommendations.length} of{" "}
                {result.pagination.total} matching dishes
              </span>
            </div>

            {preferencePills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {preferencePills.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full border border-[#ffd4bc] bg-[#fff2ea] px-3 py-0.5 text-xs font-semibold text-[#c93809] dark:border-[#4b3120] dark:bg-[#2c1a12] dark:text-[#ff9c73]"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            )}

            {result.parsedIntent.isAmbiguous &&
              result.parsedIntent.clarifyingQuestion && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <span className="font-bold">Clarifying tip: </span>
                  {result.parsedIntent.clarifyingQuestion}
                </div>
              )}
          </div>

          {result.recommendations.length === 0 ? (
            <div className={`p-8 text-center ${uiClasses.cardSurface}`}>
              <Utensils className="mx-auto h-8 w-8 text-[#a3948a]" />
              <h2 className="mt-3 text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                No matching dishes found
              </h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#6f6159] dark:text-[#a6988f]">
                {result.noResultsGuidance?.message ??
                  "None of the currently open restaurants matched every constraint in your request. Try raising your budget or relaxing a dietary or city filter."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                {result.recommendations.map((item) => {
                  const qty = getDishQuantity(item.dish.id);
                  const isBusy = mutatingDishId === item.dish.id;

                  return (
                    <article
                      key={item.dish.id}
                      className={`group flex flex-col justify-between p-5 ${uiClasses.cardInteractive}`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3.5">
                          <div className="flex min-w-0 items-start gap-3.5">
                            <FoodPhoto
                              dishId={item.dish.id}
                              dishName={item.dish.name}
                              cuisine={item.restaurant.cuisine}
                              city={item.restaurant.city}
                              className="h-18 w-20 shrink-0 rounded-xl"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <VegIndicator vegType={item.dish.veg_type} />
                                {item.dish.jain_friendly && (
                                  <span className="rounded-full bg-[#fff2ea] px-2 py-0.5 text-[10px] font-bold text-[#c93809]">
                                    Jain
                                  </span>
                                )}
                                <span className="rounded-full border border-[#ebe2d8] bg-[#fcf8f3] px-2 py-0.5 text-[10px] font-semibold text-[#5c4e47] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]">
                                  {item.restaurant.cuisine}
                                </span>
                              </div>

                              <h3 className="mt-2 truncate text-base font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                                {item.dish.name}
                              </h3>
                              <p className="mt-0.5 truncate text-xs font-semibold text-[#6f6159] dark:text-[#a6988f]">
                                {item.restaurant.name}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                              ₹{item.dish.price}
                            </p>
                            {item.estimatedTotalForParty && (
                              <p className="text-[11px] text-[#7a6d66]">
                                est. ₹{item.estimatedTotalForParty} total
                              </p>
                            )}
                            <span className="mt-1 inline-block rounded-lg bg-[#ea4c16] px-2 py-0.5 text-[10px] font-bold text-white">
                              {item.matchScore}% match
                            </span>
                          </div>
                        </div>

                        <p className="mt-3 rounded-xl bg-[#fcf8f3] px-3 py-2 text-xs leading-relaxed text-[#5c4e47] dark:bg-[#231c18] dark:text-[#d4c8c0]">
                          {item.reason}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f2eae1] pt-3.5 text-xs text-[#7a6d66] dark:border-[#2e2621] dark:text-[#a6988f]">
                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#ea4c16]" />
                            {item.restaurant.city}
                          </span>
                          <RatingBadge rating={item.dish.rating} />
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5 text-[#ea4c16]" />
                            Spice {item.dish.spice_level}/5
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {item.dish.prep_minutes} min
                          </span>
                        </div>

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
                          onChangeQuantity={(n) =>
                            void updateQuantity(item.dish.id, n, item.dish.name)
                          }
                        />
                      </div>
                    </article>
                  );
                })}
              </div>

              {result.pagination.totalPages > 1 && (
                <div className={`flex items-center justify-between px-4 py-3 text-xs text-[#5c4e47] dark:text-[#d4c8c0] ${uiClasses.cardSurface}`}>
                  <span className="font-semibold">
                    Page {result.pagination.page} of{" "}
                    {result.pagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={result.pagination.page <= 1 || loading}
                      onClick={() =>
                        void fetchRecommendations(
                          result.query,
                          result.pagination.page - 1
                        )
                      }
                      className={uiClasses.secondaryBtn}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={
                        result.pagination.page >=
                          result.pagination.totalPages || loading
                      }
                      onClick={() =>
                        void fetchRecommendations(
                          result.query,
                          result.pagination.page + 1
                        )
                      }
                      className={uiClasses.secondaryBtn}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
