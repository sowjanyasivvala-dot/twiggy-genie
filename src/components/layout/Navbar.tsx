"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Bot,
  Menu,
  Moon,
  ShoppingBag,
  Store,
  Sun,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useCart } from "@/components/commerce/CartProvider";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/assistant", label: "AI Assistant", icon: Bot },
  { href: "/restaurants", label: "Restaurants", icon: Store },
  { href: "/cart", label: "Cart", icon: ShoppingBag },
] as const;

const THEME_EVENT = "twiggy-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(THEME_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(THEME_EVENT, callback);
  };
}

function getThemeSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("twiggy_theme") === "dark";
}

export function Navbar() {
  const pathname = usePathname();
  const { cart, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const dark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => false
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  function toggleTheme() {
    const next = !dark;
    window.localStorage.setItem("twiggy_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#ebe2d8] bg-white/95 backdrop-blur-md dark:border-[#2e2621] dark:bg-[#16120f]/95">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ea4c16] to-[#f78328] text-white shadow-[0_6px_14px_rgba(234,76,22,0.28)] transition-transform group-hover:scale-105">
            <UtensilsCrossed className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="block text-lg font-extrabold tracking-[-0.04em] text-[#231a16] dark:text-[#faf5ef]">
              Twiggy <span className="text-[#ea4c16]">Genie</span>
            </span>
            <span className="hidden text-[11px] font-medium text-[#7a6d66] sm:block dark:text-[#a6988f]">
              Curated Indian Dining &amp; AI Concierge
            </span>
          </div>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-1.5 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[#fff2ea] text-[#c93809] ring-1 ring-[#ffd4bc] dark:bg-[#2c1a12] dark:text-[#ff9c73] dark:ring-[#ea4c16]/40"
                    : "text-[#4c3e37] hover:bg-[#fcf5ed] hover:text-[#c93809] dark:text-[#d4c8c0] dark:hover:bg-[#231c18]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e3d9cf] bg-[#fcf8f3] text-[#4c3e37] transition-colors hover:border-[#f8b08b] hover:bg-[#fff2ea] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={openCart}
            aria-label="Open cart"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#251e1c] px-4 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#3e302b] active:scale-[0.98] dark:bg-[#ea4c16] dark:hover:bg-[#c93809]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ea4c16] px-1.5 text-[11px] font-extrabold text-white dark:bg-[#251e1c]">
              {cart.itemCount}
            </span>
            <span className="hidden sm:inline">· ₹{cart.total}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle mobile menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e3d9cf] bg-white text-[#231a16] md:hidden dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef]"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-[#ebe2d8] bg-white px-4 py-3 md:hidden dark:border-[#2e2621] dark:bg-[#16120f]"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-xl px-3.5 py-2.5 text-sm font-bold ${
                    active
                      ? "bg-[#fff2ea] text-[#c93809] dark:bg-[#2c1a12] dark:text-[#ff9c73]"
                      : "text-[#4c3e37] hover:bg-[#fcf5ed] dark:text-[#d4c8c0] dark:hover:bg-[#231c18]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
