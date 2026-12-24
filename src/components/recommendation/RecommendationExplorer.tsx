"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  Sparkles,
  Star,
  Utensils,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";
import { VEG_BADGE_STYLES } from "@/components/commerce/veg-badges";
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
  if (prefs.cuisines.length > 0) pills.push(`Cuisine: ${prefs.cuisines.join(", ")}`);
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
    <section
      aria-label="Food recommendation engine"
      className="space-y-6"
    >
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs sm:p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="craving-query" className="sr-only">
            Describe what you want to eat
          </label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              id="craving-query"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try: Suggest spicy vegetarian breakfast under 150 in Bengaluru"
              maxLength={500}
              className="w-full rounded-xl border border-neutral-300 bg-neutral-50/60 py-3 pl-10 pr-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-500/40 disabled:cursor-not-allowed disabled:opacity-60"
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
          <span className="text-xs font-medium text-neutral-500">
            Try asking:
          </span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              disabled={loading}
              onClick={() => handleExampleClick(example)}
              className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-700 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Could not load recommendations</p>
              <p className="mt-0.5 text-rose-700">{error}</p>
            </div>
          </div>
          {activeQuery && (
            <button
              type="button"
              onClick={() => void fetchRecommendations(activeQuery, 1)}
              className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {loading && (
        <div
          aria-live="polite"
          className="grid gap-4 sm:grid-cols-2"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-neutral-200 bg-white p-5"
            >
              <div className="h-4 w-2/3 rounded bg-neutral-200" />
              <div className="mt-3 h-3 w-1/2 rounded bg-neutral-100" />
              <div className="mt-6 h-3 w-full rounded bg-neutral-100" />
              <div className="mt-2 h-3 w-4/5 rounded bg-neutral-100" />
            </div>
          ))}
        </div>
      )}

      {!loading && result && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <ChefHat className="h-4 w-4 text-orange-500" />
                <span>
                  Intent:{" "}
                  <span className="text-orange-600">
                    {result.parsedIntent.label.replace(/_/g, " ")}
                  </span>
                </span>
              </div>
              <span className="text-xs font-medium text-neutral-500">
                Showing {result.recommendations.length} of{" "}
                {result.pagination.total} matching dishes
              </span>
            </div>

            {preferencePills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {preferencePills.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-800"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            )}

            {result.parsedIntent.isAmbiguous &&
              result.parsedIntent.clarifyingQuestion && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <span className="font-semibold">Clarifying tip: </span>
                  {result.parsedIntent.clarifyingQuestion}
                </div>
              )}
          </div>

          {result.recommendations.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
              <Utensils className="mx-auto h-8 w-8 text-neutral-400" />
              <h2 className="mt-3 text-base font-semibold text-neutral-900">
                No matching dishes found
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-neutral-600">
                None of the currently open restaurants matched every constraint
                in your request. Try raising your budget or relaxing a dietary or
                city filter.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {result.recommendations.map((item) => {
                  const vegStyle = VEG_BADGE_STYLES[item.dish.veg_type];
                  return (
                    <article
                      key={item.dish.id}
                      className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs transition-colors hover:border-orange-300"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${vegStyle.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${vegStyle.dotClass}`}
                                />
                                {vegStyle.label}
                              </span>
                              {item.dish.jain_friendly && (
                                <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700">
                                  Jain
                                </span>
                              )}
                              <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                                {item.restaurant.cuisine}
                              </span>
                            </div>

                            <h3 className="mt-2.5 text-base font-semibold text-neutral-950">
                              {item.dish.name}
                            </h3>
                            <p className="mt-0.5 text-sm font-medium text-neutral-700">
                              {item.restaurant.name}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="text-lg font-bold text-neutral-950">
                              ₹{item.dish.price}
                            </p>
                            {item.estimatedTotalForParty && (
                              <p className="text-[11px] text-neutral-500">
                                est. ₹{item.estimatedTotalForParty} total
                              </p>
                            )}
                            <span className="mt-1 inline-block rounded-md bg-orange-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                              {item.matchScore}% match
                            </span>
                          </div>
                        </div>

                        <p className="mt-3 rounded-xl bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-700">
                          {item.reason}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3 text-xs text-neutral-500">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                            {item.restaurant.city}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 text-orange-500" />
                            {item.dish.rating.toFixed(1)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5 text-orange-500" />
                            Spice {item.dish.spice_level}/5
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-neutral-400" />
                            {item.dish.prep_minutes} min
                          </span>
                        </div>

                        {(() => {
                          const qty = getDishQuantity(item.dish.id);
                          const isBusy = mutatingDishId === item.dish.id;
                          return qty > 0 ? (
                            <div className="inline-flex items-center rounded-xl border border-orange-300 bg-orange-50">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void updateQuantity(item.dish.id, qty - 1)
                                }
                                className="px-2 py-1 text-orange-700 hover:bg-orange-100 disabled:opacity-40"
                                aria-label={`Decrease ${item.dish.name}`}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[1.75rem] text-center text-xs font-bold text-orange-900">
                                {isBusy ? (
                                  <Loader2 className="mx-auto h-3 w-3 animate-spin" />
                                ) : (
                                  qty
                                )}
                              </span>
                              <button
                                type="button"
                                disabled={isBusy || !item.restaurant.is_open}
                                onClick={() =>
                                  void updateQuantity(item.dish.id, qty + 1)
                                }
                                className="px-2 py-1 text-orange-700 hover:bg-orange-100 disabled:opacity-40"
                                aria-label={`Increase ${item.dish.name}`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || !item.restaurant.is_open}
                              onClick={() => void addToCart(item.dish.id, 1)}
                              className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              Add to Cart
                            </button>
                          );
                        })()}
                      </div>
                    </article>
                  );
                })}
              </div>

              {result.pagination.totalPages > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">
                  <span>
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
                      className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={
                        result.pagination.page >= result.pagination.totalPages ||
                        loading
                      }
                      onClick={() =>
                        void fetchRecommendations(
                          result.query,
                          result.pagination.page + 1
                        )
                      }
                      className="rounded-lg border border-neutral-200 px-3 py-1.5 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40"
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
