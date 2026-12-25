import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-10 border-t border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#16120f]">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-9 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#ea4c16] to-[#f78328] text-white shadow-2xs">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <span className="text-base font-extrabold tracking-tight text-[#231a16] dark:text-[#faf5ef]">
              Twiggy <span className="text-[#ea4c16]">Genie</span>
            </span>
          </div>
          <p className="text-xs font-medium text-[#6f6159] dark:text-[#9e9189]">
            Your cravings. Your rules. One conversation. &middot; 120
            restaurants &middot; 3,000 verified dishes &middot; Simulated
            ordering demo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-[#5c4e47] dark:text-[#b5a79e]">
          <Link href="/" className="transition-colors hover:text-[#ea4c16]">
            Home
          </Link>
          <Link
            href="/assistant"
            className="transition-colors hover:text-[#ea4c16]"
          >
            AI Assistant
          </Link>
          <Link
            href="/restaurants"
            className="transition-colors hover:text-[#ea4c16]"
          >
            Restaurants
          </Link>
          <Link href="/cart" className="transition-colors hover:text-[#ea4c16]">
            Cart
          </Link>
        </div>
      </div>
    </footer>
  );
}
