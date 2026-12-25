"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { AlertCircle, KeyRound, Loader2, MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { uiClasses } from "@/components/ui/DesignSystem";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ForgotPasswordSchema } from "@/schemas/auth";

function ForgotPasswordInner() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = ForgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please enter a valid email address."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(
        "Supabase Auth is not configured in this environment yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to use password recovery."
      );
      return;
    }

    setSubmitting(true);
    try {
      const origin = window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: `${origin}/auth/callback?type=recovery&next=/reset-password`,
        }
      );

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSentTo(parsed.data.email);
    } catch {
      setErrorMessage(
        "Unable to send password recovery email right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email address and we will send a secure password recovery link."
      footer={
        <p>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-bold text-[#ea4c16] hover:underline"
          >
            Back to login
          </Link>
        </p>
      }
    >
      {sentTo ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <MailCheck className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            Recovery email sent
          </h2>
          <p className="text-sm leading-relaxed text-[#5c4f48] dark:text-[#b4a79e]">
            If an account exists for{" "}
            <span className="font-bold text-[#231a16] dark:text-[#faf5ef]">
              {sentTo}
            </span>
            , you will receive a password reset link shortly.
          </p>
          <Link href="/login" className={`w-full ${uiClasses.primaryBtn}`}>
            Return to Login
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
              htmlFor="forgot-email"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Email Address
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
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
                Sending reset link…
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Send Recovery Link
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-12">
          <div className="h-72 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
        </div>
      }
    >
      <ForgotPasswordInner />
    </Suspense>
  );
}
