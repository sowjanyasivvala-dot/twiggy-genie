"use client";

import { Suspense, type ReactNode } from "react";
import { CartDrawer } from "@/components/commerce/CartDrawer";
import { CartProvider } from "@/components/commerce/CartProvider";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <CartProvider>
      <div className="flex min-h-screen flex-col bg-[#fffcf9] text-neutral-900 transition-colors dark:bg-neutral-950 dark:text-neutral-100">
        <Suspense
          fallback={
            <header className="h-16 border-b border-neutral-200/80 bg-white/90 dark:border-neutral-800 dark:bg-neutral-950/90" />
          }
        >
          <Navbar />
        </Suspense>
        <div className="flex-1">{children}</div>
        <Footer />
        <CartDrawer />
      </div>
    </CartProvider>
  );
}
