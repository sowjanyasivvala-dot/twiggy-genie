import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500 text-white">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold text-neutral-950 dark:text-white">
              Twiggy Genie
            </span>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Your cravings. Your rules. One conversation. &middot; 120
            restaurants &middot; 3,000 verified dishes &middot; Simulated
            ordering demo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
          <Link href="/" className="hover:text-orange-600">
            Home
          </Link>
          <Link href="/assistant" className="hover:text-orange-600">
            AI Assistant
          </Link>
          <Link href="/restaurants" className="hover:text-orange-600">
            Restaurants
          </Link>
          <Link href="/cart" className="hover:text-orange-600">
            Cart
          </Link>
        </div>
      </div>
    </footer>
  );
}
