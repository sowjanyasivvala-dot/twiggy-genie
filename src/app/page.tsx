import { Sparkles, UtensilsCrossed } from "lucide-react";
import { RecommendationExplorer } from "@/components/recommendation/RecommendationExplorer";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-neutral-900">
              Twiggy Genie
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            Recommendation Engine Live
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-10 sm:px-6 sm:py-14">
        <section className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-orange-500" />
            AI-powered food ordering platform
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-neutral-950 sm:text-5xl">
            Twiggy Genie
          </h1>

          <p className="mt-2.5 text-lg font-medium text-orange-600 sm:text-2xl">
            Your cravings. Your rules. One conversation.
          </p>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-600 sm:text-base">
            Describe your craving, dietary preferences, spice tolerance, or
            budget in plain English to discover matching dishes from open
            restaurants across 6 cities.
          </p>
        </section>

        <RecommendationExplorer />
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-5 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Twiggy Genie &middot; AI-Powered Food Ordering Platform</span>
          <span>120 restaurants &middot; 3,000 dishes</span>
        </div>
      </footer>
    </div>
  );
}
