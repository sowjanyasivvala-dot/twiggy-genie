"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  Bot,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  ShoppingBag,
  Store,
  Sun,
  User,
  UserPlus,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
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

function getDisplayInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { cart, openCart } = useCart();
  const {
    user,
    profile,
    loadingAuth,
    signOut,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
  } = useOptionalAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const dark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => false
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function toggleTheme() {
    const next = !dark;
    window.localStorage.setItem("twiggy_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  async function handleLogout() {
    setDropdownOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
  }

  const displayName =
    profile?.fullName || user?.fullName || user?.email?.split("@")[0] || "Account";

  return (
    <header className="sticky top-0 z-40 border-b border-[#ebe2d8] bg-white/95 backdrop-blur-md dark:border-[#2e2621] dark:bg-[#16120f]/95">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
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

          {!loadingAuth && user ? (
            <div ref={dropdownRef} className="relative hidden md:block">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((open) => !open)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e3d9cf] bg-[#fff8f2] pr-3 pl-1.5 text-xs font-bold text-[#231a16] transition-colors hover:border-[#f8b08b] hover:bg-[#fff2ea] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ea4c16] text-[11px] font-extrabold text-white">
                  {getDisplayInitials(displayName)}
                </span>
                <span className="max-w-28 truncate">{displayName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#7a6d66]" />
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#ebe2d8] bg-white p-2 shadow-[0_14px_34px_rgba(35,26,22,0.14)] dark:border-[#2e2621] dark:bg-[#1b1613]"
                >
                  <div className="border-b border-[#f2eae1] px-3 py-2 dark:border-[#2e2621]">
                    <p className="truncate text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                      {displayName}
                    </p>
                    <p className="truncate text-[11px] text-[#7a6d66] dark:text-[#9e9189]">
                      {user.email}
                    </p>
                  </div>

                  <div className="mt-1.5 flex flex-col gap-0.5">
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#3a2f2a] transition-colors hover:bg-[#fff2ea] hover:text-[#c93809] dark:text-[#d4c8c0] dark:hover:bg-[#2c1a12]"
                    >
                      <User className="h-3.5 w-3.5" />
                      My Profile
                    </Link>
                    <Link
                      href="/orders"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#3a2f2a] transition-colors hover:bg-[#fff2ea] hover:text-[#c93809] dark:text-[#d4c8c0] dark:hover:bg-[#2c1a12]"
                    >
                      <Package className="h-3.5 w-3.5" />
                      My Orders
                    </Link>
                    <Link
                      href="/assistant"
                      role="menuitem"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#3a2f2a] transition-colors hover:bg-[#fff2ea] hover:text-[#c93809] dark:text-[#d4c8c0] dark:hover:bg-[#2c1a12]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Chat History
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-1.5 md:flex">
              <Link
                href="/login"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e3d9cf] bg-white px-4 text-xs font-bold text-[#231a16] transition-colors hover:border-[#f8b08b] hover:bg-[#fff6ec] hover:text-[#c93809] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Login
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#ea4c16] px-4 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#c93809]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Sign Up
              </Link>
            </div>
          )}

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

      {sessionExpiredNotice && (
        <div
          role="status"
          className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              {sessionExpiredNotice}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <Link href="/login" className="font-bold underline">
                Log in
              </Link>
              <button
                type="button"
                onClick={clearSessionExpiredNotice}
                className="font-bold opacity-75 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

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

            <div className="mt-2 border-t border-[#f2eae1] pt-2.5 dark:border-[#2e2621]">
              {!loadingAuth && user ? (
                <div className="flex flex-col gap-1">
                  <div className="px-3.5 py-1.5">
                    <p className="text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-[#7a6d66] dark:text-[#9e9189]">
                      {user.email}
                    </p>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#4c3e37] hover:bg-[#fcf5ed] dark:text-[#d4c8c0]"
                  >
                    <User className="h-4 w-4 text-[#ea4c16]" />
                    My Profile
                  </Link>
                  <Link
                    href="/orders"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#4c3e37] hover:bg-[#fcf5ed] dark:text-[#d4c8c0]"
                  >
                    <Package className="h-4 w-4 text-[#ea4c16]" />
                    My Orders
                  </Link>
                  <Link
                    href="/assistant"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#4c3e37] hover:bg-[#fcf5ed] dark:text-[#d4c8c0]"
                  >
                    <MessageSquare className="h-4 w-4 text-[#ea4c16]" />
                    Chat History
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold text-rose-700 hover:bg-rose-50 dark:text-rose-300"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e3d9cf] bg-white px-3.5 py-2.5 text-xs font-bold text-[#231a16] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef]"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ea4c16] px-3.5 py-2.5 text-xs font-bold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Sign Up
                  </Link>
                </div>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
