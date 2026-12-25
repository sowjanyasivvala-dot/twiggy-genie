import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAuthConfiguration } from "@/lib/supabase/config";

/**
 * Refreshes expiring Supabase Auth session cookies on incoming requests.
 * Leaves guest requests untouched and no-ops cleanly when Supabase Auth
 * environment variables are not configured.
 */
export async function updateSupabaseSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const cfg = getSupabaseAuthConfiguration();

  if (!cfg.configured || !cfg.url || !cfg.anonKey) {
    return response;
  }

  try {
    const supabase = createServerClient(cfg.url, cfg.anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    await supabase.auth.getUser();
  } catch {
    // Allow graceful fallback to unauthenticated/guest mode when auth cookies
    // are expired or Supabase Auth is temporarily unreachable.
  }

  return response;
}
