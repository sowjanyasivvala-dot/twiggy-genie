"use client";

import { Suspense, type ReactNode } from "react";
import { FloatingGenieWidget } from "@/components/agent/FloatingGenieWidget";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { CartDrawer } from "@/components/commerce/CartDrawer";
import { CartProvider } from "@/components/commerce/CartProvider";
import { CartToast } from "@/components/commerce/CartToast";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <CartProvider>
        <div className="flex min-h-screen flex-col bg-[#fcf8f3] text-[#231a16] transition-colors dark:bg-[#120f0d] dark:text-[#faf5ef]">
          <a href="#main-content" className="skip-link">
            Skip to main content
          </a>
          <Suspense
            fallback={
              <header className="h-18 border-b border-[#ebe2d8] bg-white/95 dark:border-[#2e2621] dark:bg-[#16120f]" />
            }
          >
            <Navbar />
          </Suspense>
          <div id="main-content" className="flex-1">
            {children}
          </div>
          <Footer />
          <CartDrawer />
          <CartToast />
          <Suspense fallback={null}>
            <FloatingGenieWidget />
          </Suspense>
        </div>
      </CartProvider>
    </AuthProvider>
  );
}
