export interface SupabaseAuthConfiguration {
  url: string | null;
  anonKey: string | null;
  configured: boolean;
}

/**
 * Normalizes a Supabase URL env value to its project origin
 * (for example stripping accidental `/rest/v1/` suffixes).
 */
export function normalizeSupabaseProjectUrl(rawUrl?: string | null): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Reads public Supabase Auth client settings from environment variables.
 * Never logs or exposes credentials or service-role secrets.
 */
export function getSupabaseAuthConfiguration(): SupabaseAuthConfiguration {
  const url = normalizeSupabaseProjectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;

  return {
    url,
    anonKey,
    configured: Boolean(url && anonKey),
  };
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseAuthConfiguration().configured;
}
