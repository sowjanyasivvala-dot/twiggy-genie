"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
} from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { uiClasses } from "@/components/ui/DesignSystem";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ResetPasswordSchema } from "@/schemas/auth";

function ResetPasswordInner() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(getSupabaseBrowserClient())
  );
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    getSupabaseBrowserClient()
      ? null
      : "Supabase Auth is not configured in this environment yet."
  );
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    let cancelled = false;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setHasRecoverySession(Boolean(data.session));
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || Boolean(session)) {
        setHasRecoverySession(true);
        setErrorMessage(null);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = ResetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please check your new password."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage("Supabase Auth is not configured.");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setUpdated(true);
      setTimeout(() => {
        router.push("/profile");
        router.refresh();
      }, 1500);
    } catch {
      setErrorMessage("Unable to update password right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password to secure your Twiggy Genie account."
      footer={
        <p>
          Need a fresh reset link?{" "}
          <Link
            href="/forgot-password"
            className="font-bold text-[#ea4c16] hover:underline"
          >
            Request another email
          </Link>
        </p>
      }
    >
      {checkingSession ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm font-medium text-[#6f6159]">
          <Loader2 className="h-4 w-4 animate-spin text-[#ea4c16]" />
          Verifying recovery session…
        </div>
      ) : updated ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            Password updated
          </h2>
          <p className="text-sm text-[#5c4f48] dark:text-[#b4a79e]">
            Your password has been updated. Redirecting to your profile…
          </p>
          <Link href="/profile" className={`w-full ${uiClasses.primaryBtn}`}>
            Continue to Profile
          </Link>
        </div>
      ) : !hasRecoverySession ? (
        <div className="space-y-4 text-center">
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              {errorMessage ??
                "Your password recovery link has expired or is missing. Request a fresh link to reset your password."}
            </span>
          </div>
          <Link
            href="/forgot-password"
            className={`w-full ${uiClasses.primaryBtn}`}
          >
            Request New Reset Link
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="reset-password"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              New Password
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className={`${uiClasses.inputField} pr-10`}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-2.5 flex items-center text-[#7a6d66] hover:text-[#231a16]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Confirm New Password
            </label>
            <input
              id="reset-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              className={uiClasses.inputField}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className={`w-full ${uiClasses.primaryBtn}`}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating password…
              </>
            ) : (
              <>
                <LockKeyhole className="h-4 w-4" />
                Update Password
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-12">
          <div className="h-72 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
