"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldCheck, UtensilsCrossed } from "lucide-react";
import { uiClasses } from "@/components/ui/DesignSystem";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 text-center">
        <Link
          href="/"
          className="mx-auto inline-flex items-center gap-2.5 rounded-2xl border border-[#f2e2d5] bg-white px-4 py-2 shadow-xs dark:border-[#2e2621] dark:bg-[#1b1613]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#ea4c16] to-[#f78328] text-white">
            <UtensilsCrossed className="h-4 w-4" />
          </span>
          <span className="text-base font-extrabold tracking-[-0.03em] text-[#231a16] dark:text-[#faf5ef]">
            Twiggy <span className="text-[#ea4c16]">Genie</span>
          </span>
        </Link>

        <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
          {title}
        </h1>
        <p className="mt-1.5 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
          {subtitle}
        </p>
      </div>

      <section className={`p-6 sm:p-7 ${uiClasses.cardSurface}`}>
        {children}
      </section>

      {footer && (
        <div className="mt-5 text-center text-xs font-medium text-[#6f6159] dark:text-[#a6988f]">
          {footer}
        </div>
      )}

      <p className="mt-6 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#8b7e76] dark:text-[#8f827a]">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        Secured with Supabase Auth · Guest browsing remains available anytime
      </p>
    </main>
  );
}
