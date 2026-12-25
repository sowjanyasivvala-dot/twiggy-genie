"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/lib/supabase/server";
import type { UserProfileView } from "@/services/user-profile-service";

const GUEST_SESSION_STORAGE_KEY = "twiggy_genie_cart_session_v1";

interface AuthContextValue {
  user: AuthenticatedUser | null;
  profile: UserProfileView | null;
  loadingAuth: boolean;
  authConfigured: boolean;
  sessionExpiredNotice: string | null;
  refreshProfile: () => Promise<UserProfileView | null>;
  setProfile: (profile: UserProfileView | null) => void;
  signOut: () => Promise<void>;
  clearSessionExpiredNotice: () => void;
}

const DEFAULT_UNAUTHENTICATED_CONTEXT: AuthContextValue = {
  user: null,
  profile: null,
  loadingAuth: false,
  authConfigured: false,
  sessionExpiredNotice: null,
  refreshProfile: async () => null,
  setProfile: () => {},
  signOut: async () => {},
  clearSessionExpiredNotice: () => {},
};

const AuthContext = createContext<AuthContextValue | null>(null);

function toClientAuthUser(raw: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  email_confirmed_at?: string | null;
} | null): AuthenticatedUser | null {
  if (!raw?.id || !raw.email) {
    return null;
  }
  const metaName =
    typeof raw.user_metadata?.full_name === "string"
      ? raw.user_metadata.full_name.trim()
      : null;

  return {
    id: raw.id,
    email: raw.email,
    fullName: metaName && metaName.length > 0 ? metaName : null,
    emailConfirmed: Boolean(raw.email_confirmed_at),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<UserProfileView | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(() =>
    Boolean(getSupabaseBrowserClient())
  );
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<
    string | null
  >(null);

  const authConfigured = Boolean(getSupabaseBrowserClient());
  const userSignedOutManuallyRef = useRef(false);
  const claimedGuestSessionRef = useRef<string | null>(null);
  const wasAuthenticatedRef = useRef(false);

  const refreshProfile = useCallback(async (): Promise<UserProfileView | null> => {
    try {
      const response = await fetch("/api/profile", { cache: "no-store" });
      if (!response.ok) {
        if (response.status === 401) {
          setProfile(null);
        }
        return null;
      }
      const data = (await response.json()) as { profile?: UserProfileView };
      if (data.profile) {
        setProfile(data.profile);
        return data.profile;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const claimGuestSession = useCallback(async () => {
    if (typeof window === "undefined") return;
    const guestId = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (
      !guestId ||
      guestId === "default" ||
      guestId.startsWith("usr_") ||
      claimedGuestSessionRef.current === guestId
    ) {
      return;
    }

    claimedGuestSessionRef.current = guestId;
    try {
      await fetch("/api/auth/claim-guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestSessionId: guestId }),
      });
    } catch {
      claimedGuestSessionRef.current = null;
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    let cancelled = false;

    async function bootstrapSession() {
      if (!supabase) return;
      try {
        const [{ data: sessionData }, { data: userData, error: userError }] =
          await Promise.all([
            supabase.auth.getSession(),
            supabase.auth.getUser(),
          ]);

        if (cancelled) return;

        if (sessionData.session && (userError || !userData.user)) {
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          setUser(null);
          setProfile(null);
          setSessionExpiredNotice(
            "Your session expired. Please log in again to access your account."
          );
          wasAuthenticatedRef.current = false;
          return;
        }

        const verified = toClientAuthUser(userData.user ?? null);
        setUser(verified);
        wasAuthenticatedRef.current = Boolean(verified);
        if (verified) {
          setSessionExpiredNotice(null);
          await claimGuestSession();
          await refreshProfile();
        }
      } catch {
        if (!cancelled) {
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (!cancelled) {
          setLoadingAuth(false);
        }
      }
    }

    void bootstrapSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = toClientAuthUser(session?.user ?? null);

      if (event === "SIGNED_OUT") {
        const expiredUnexpectedly =
          wasAuthenticatedRef.current && !userSignedOutManuallyRef.current;
        userSignedOutManuallyRef.current = false;
        wasAuthenticatedRef.current = false;
        claimedGuestSessionRef.current = null;
        setUser(null);
        setProfile(null);
        if (expiredUnexpectedly) {
          setSessionExpiredNotice(
            "Your login session has expired. Please sign in again."
          );
        }
        return;
      }

      if (nextUser) {
        wasAuthenticatedRef.current = true;
        setSessionExpiredNotice(null);
        setUser(nextUser);
        void (async () => {
          await claimGuestSession();
          await refreshProfile();
        })();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [claimGuestSession, refreshProfile]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    userSignedOutManuallyRef.current = true;
    wasAuthenticatedRef.current = false;
    claimedGuestSessionRef.current = null;
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    setProfile(null);
    setSessionExpiredNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loadingAuth,
      authConfigured,
      sessionExpiredNotice,
      refreshProfile,
      setProfile,
      signOut,
      clearSessionExpiredNotice: () => setSessionExpiredNotice(null),
    }),
    [
      user,
      profile,
      loadingAuth,
      authConfigured,
      sessionExpiredNotice,
      refreshProfile,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuth(): AuthContextValue {
  return useContext(AuthContext) ?? DEFAULT_UNAUTHENTICATED_CONTEXT;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
