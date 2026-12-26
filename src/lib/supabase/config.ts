export interface SupabaseAuthConfiguration {
  url: string | null;
  anonKey: string | null;
  configured: boolean;
}

/**
 * Reads public Supabase Auth client settings from environment variables.
 * Never logs or exposes credentials or service-role secrets.
 */
export function getSupabaseAuthConfiguration(): SupabaseAuthConfiguration {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;

  const validUrl =
    url !== null && (url.startsWith("https://") || url.startsWith("http://"));

  return {
    url: validUrl ? url : null,
    anonKey,
    configured: Boolean(validUrl && anonKey),
  };
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseAuthConfiguration().configured;
}
