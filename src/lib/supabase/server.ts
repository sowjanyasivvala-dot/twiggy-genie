import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { AuthenticatedUser } from "@/lib/auth/session-shared";
import { getSupabaseAuthConfiguration } from "@/lib/supabase/config";

export type { AuthenticatedUser };

export function mapSupabaseUser(user: User | null): AuthenticatedUser | null {
  if (!user || !user.id || !user.email) {
    return null;
  }
  const metaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : null;

  return {
    id: user.id,
    email: user.email,
    fullName: metaName && metaName.length > 0 ? metaName : null,
    emailConfirmed: Boolean(user.email_confirmed_at),
  };
}

/**
 * Creates a cookie-aware Supabase SSR client for Server Components and Route Handlers.
 * Returns null cleanly when Supabase Auth environment variables are unconfigured
 * or when invoked outside an active Next.js request scope (e.g. unit tests).
 */
export async function createSupabaseServerClient() {
  const cfg = getSupabaseAuthConfiguration();
  if (!cfg.configured || !cfg.url || !cfg.anonKey) {
    return null;
  }

  try {
    const cookieStore = await cookies();
    return createServerClient(cfg.url, cfg.anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Read-only cookie stores in Server Components safely ignore setAll;
            // middleware refreshes expired session cookies on navigation.
          }
        },
      },
    });
  } catch {
    return null;
  }
}

/**
 * Verifies the current authenticated Supabase user via Supabase Auth (getUser).
 * Supports both HTTP cookies and optional Bearer Authorization headers.
 */
export async function getAuthenticatedUser(
  request?: Request
): Promise<AuthenticatedUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  try {
    const authHeader = request?.headers.get("authorization");
    const bearer =
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : undefined;

    const { data, error } = bearer
      ? await supabase.auth.getUser(bearer)
      : await supabase.auth.getUser();

    if (error || !data.user) {
      return null;
    }

    return mapSupabaseUser(data.user);
  } catch {
    return null;
  }
}
