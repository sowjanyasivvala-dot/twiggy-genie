"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeSupabaseProjectUrl } from "@/lib/supabase/config";

let cachedClient: SupabaseClient | null = null;

/**
 * Returns a singleton browser Supabase client when public Auth environment
 * variables are configured, or null when running without Supabase Auth keys.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = normalizeSupabaseProjectUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL
  );
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  if (!cachedClient) {
    try {
      cachedClient = createBrowserClient(url, anonKey);
    } catch {
      return null;
    }
  }
  return cachedClient;
}
