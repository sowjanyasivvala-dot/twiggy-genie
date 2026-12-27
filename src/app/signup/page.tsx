"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  UserPlus,
} from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { uiClasses } from "@/components/ui/DesignSystem";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { SignUpSchema } from "@/schemas/auth";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/profile?verified=1";
  }
  return raw;
}

function SignUpFormInner() {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const verifiedNext = sanitizeNextPath(rawNext);
  const loginHref =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? `/login?next=${encodeURIComponent(rawNext)}`
      : "/login";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verificationSentTo, setVerificationSentTo] = useState<string | null>(
    null
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = SignUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please review your details."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(
        "Supabase Auth is not configured in this environment yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable sign up."
      );
      return;
    }

    setSubmitting(true);
    try {
      const origin = window.location.origin;
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
          },
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(
            verifiedNext
          )}`,
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setErrorMessage(
          "An account with this email already exists. Try logging in or resetting your password."
        );
        return;
      }

      setVerificationSentTo(parsed.data.email);
    } catch {
      setErrorMessage("Could not complete sign up. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!verificationSentTo) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    setResending(true);
    setErrorMessage(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: verificationSentTo,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            verifiedNext
          )}`,
        },
      });
      if (error) {
        setErrorMessage(error.message);
      }
    } catch {
      setErrorMessage("Unable to resend verification email right now.");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell
      title="Create your Twiggy Genie account"
      subtitle="Save your dietary rules, sync carts across devices, and track every order."
      footer={
        <p>
          Already have an account?{" "}
          <Link
            href={loginHref}
            className="font-bold text-[#ea4c16] hover:underline"
          >
            Log in here
          </Link>
        </p>
      }
    >
      {verificationSentTo ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <MailCheck className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#231a16] dark:text-[#faf5ef]">
            Verify your email address
          </h2>
          <p className="text-sm leading-relaxed text-[#5c4f48] dark:text-[#b4a79e]">
            We sent a confirmation link to{" "}
            <span className="font-bold text-[#231a16] dark:text-[#faf5ef]">
              {verificationSentTo}
            </span>
            . Click the link in your inbox to activate your account and sync your
            saved food preferences.
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <button
              type="button"
              disabled={resending}
              onClick={() => void handleResendVerification()}
              className={`flex-1 ${uiClasses.secondaryBtn}`}
            >
              {resending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              )}
              Resend Verification Email
            </button>
            <Link href={loginHref} className={`flex-1 ${uiClasses.primaryBtn}`}>
              Go to Login
            </Link>
          </div>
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
              htmlFor="signup-full-name"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Full Name
            </label>
            <input
              id="signup-full-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className={uiClasses.inputField}
            />
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={uiClasses.inputField}
            />
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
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
              htmlFor="signup-confirm-password"
              className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
            >
              Confirm Password
            </label>
            <input
              id="signup-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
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
                Creating account…
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create Account
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-12">
          <div className="h-96 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
        </div>
      }
    >
      <SignUpFormInner />
    </Suspense>
  );
}
