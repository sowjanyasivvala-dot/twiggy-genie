"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogIn,
  MessageSquare,
  Package,
  Save,
  ShieldCheck,
  User,
} from "lucide-react";
import { useOptionalAuth } from "@/components/auth/AuthProvider";
import { uiClasses } from "@/components/ui/DesignSystem";
import type { AuthenticatedUser } from "@/lib/supabase/server";
import type { UserProfileView } from "@/services/user-profile-service";

const OFFICIAL_CITIES = [
  "",
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
] as const;

const DIET_CHOICES = [
  { value: "", label: "No fixed preference" },
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "egg", label: "Eggetarian" },
  { value: "nonveg", label: "Non-veg" },
] as const;

const ALLERGEN_CHOICES = [
  "dairy",
  "peanut",
  "tree_nut",
  "gluten",
  "soy",
  "shellfish",
  "egg",
] as const;

function ProfileEditorForm({
  user,
  profile,
  onProfileSaved,
}: {
  user: AuthenticatedUser;
  profile: UserProfileView | null;
  onProfileSaved: (next: UserProfileView) => void;
}) {
  const [fullName, setFullName] = useState(
    () =>
      profile?.fullName ??
      user.fullName ??
      user.email.split("@")[0] ??
      ""
  );
  const [phone, setPhone] = useState(() => profile?.phone ?? "");
  const [defaultCity, setDefaultCity] = useState(
    () => profile?.defaultCity ?? ""
  );
  const [defaultAddress, setDefaultAddress] = useState(
    () => profile?.defaultAddress ?? ""
  );
  const [dietPreference, setDietPreference] = useState<
    "" | "veg" | "egg" | "nonveg" | "jain"
  >(() => profile?.dietPreference ?? "");
  const [allergens, setAllergens] = useState<string[]>(
    () => profile?.allergenPreferences ?? []
  );

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          defaultCity: defaultCity || null,
          defaultAddress: defaultAddress.trim() || null,
          dietPreference: dietPreference || null,
          allergenPreferences: allergens,
        }),
      });
      const data = (await response.json()) as {
        profile?: UserProfileView;
        error?: string;
      };
      if (!response.ok || !data.profile) {
        setErrorMessage(data.error ?? "Failed to update profile.");
        return;
      }
      onProfileSaved(data.profile);
      setSaveMessage("Profile saved successfully.");
    } catch {
      setErrorMessage("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {saveMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{saveMessage}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="profile-full-name"
            className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
          >
            Full Name
          </label>
          <input
            id="profile-full-name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={uiClasses.inputField}
          />
        </div>

        <div>
          <label
            htmlFor="profile-phone"
            className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
          >
            Phone Number (Optional)
          </label>
          <input
            id="profile-phone"
            type="tel"
            maxLength={24}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className={uiClasses.inputField}
          />
        </div>

        <div>
          <label
            htmlFor="profile-city"
            className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
          >
            Default City
          </label>
          <select
            id="profile-city"
            value={defaultCity}
            onChange={(e) => setDefaultCity(e.target.value)}
            className={uiClasses.inputField}
          >
            {OFFICIAL_CITIES.map((city) => (
              <option key={city || "none"} value={city}>
                {city || "Select a city"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="profile-diet"
            className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
          >
            Default Dietary Preference
          </label>
          <select
            id="profile-diet"
            value={dietPreference}
            onChange={(e) =>
              setDietPreference(
                e.target.value as "" | "veg" | "egg" | "nonveg" | "jain"
              )
            }
            className={uiClasses.inputField}
          >
            {DIET_CHOICES.map((opt) => (
              <option key={opt.value || "none"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="profile-address"
          className="mb-1.5 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]"
        >
          Default Delivery Address (Optional)
        </label>
        <input
          id="profile-address"
          type="text"
          maxLength={300}
          value={defaultAddress}
          onChange={(e) => setDefaultAddress(e.target.value)}
          placeholder="House / Flat, Street, Landmark"
          className={uiClasses.inputField}
        />
      </div>

      <div>
        <span className="mb-2 block text-xs font-bold text-[#3a2f2a] dark:text-[#d4c8c0]">
          Allergens to Exclude
        </span>
        <div className="flex flex-wrap gap-2">
          {ALLERGEN_CHOICES.map((item) => {
            const selected = allergens.includes(item);
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleAllergen(item)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  selected
                    ? "bg-[#ea4c16] text-white"
                    : "border border-[#e3d9cf] bg-[#fcf8f3] text-[#4c3e37] hover:border-[#f8b08b] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#d4c8c0]"
                }`}
              >
                {item.replace("_", " ")}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button type="submit" disabled={saving} className={uiClasses.primaryBtn}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving changes…
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Profile
            </>
          )}
        </button>
      </div>
    </form>
  );
}

function ProfilePageInner() {
  const searchParams = useSearchParams();
  const justVerified = searchParams.get("verified") === "1";

  const { user, profile, loadingAuth, setProfile } = useOptionalAuth();

  if (loadingAuth) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
        <div className="h-80 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
        <section className={`p-7 text-center ${uiClasses.cardSurface}`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff2ea] text-[#ea4c16] dark:bg-[#2c1a12]">
            <User className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-[#231a16] dark:text-[#faf5ef]">
            Sign in to view your profile
          </h1>
          <p className="mt-2 text-sm text-[#6f6159] dark:text-[#a6988f]">
            Manage your delivery defaults, dietary restrictions, order history,
            and persistent AI conversations in one place.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/login?next=/profile" className={uiClasses.primaryBtn}>
              <LogIn className="h-4 w-4" />
              Log In
            </Link>
            <Link href="/signup" className={uiClasses.secondaryBtn}>
              Create Account
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-[#231a16] sm:text-3xl dark:text-[#faf5ef]">
            My Profile &amp; Food Preferences
          </h1>
          <p className="mt-1 text-sm font-medium text-[#6f6159] dark:text-[#a6988f]">
            Keep your account details, delivery address, and dietary rules up to
            date.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/orders" className={uiClasses.secondaryBtn}>
            <Package className="h-3.5 w-3.5 text-[#ea4c16]" />
            My Orders
          </Link>
          <Link href="/assistant" className={uiClasses.secondaryBtn}>
            <MessageSquare className="h-3.5 w-3.5 text-[#ea4c16]" />
            Chat History
          </Link>
        </div>
      </div>

      {justVerified && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Email verified! Your Twiggy Genie account is now active and linked
            to your carts, orders, and chat history.
          </span>
        </div>
      )}

      <section className={`p-6 sm:p-7 ${uiClasses.cardSurface}`}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#f2eae1] pb-4 dark:border-[#2e2621]">
          <div>
            <p className="text-sm font-extrabold text-[#231a16] dark:text-[#faf5ef]">
              {user.email}
            </p>
            <p className="text-xs text-[#7a6d66] dark:text-[#9e9189]">
              Account ID synced with Supabase Auth
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {user.emailConfirmed ? "Email Verified" : "Verification Pending"}
          </span>
        </div>

        <ProfileEditorForm
          key={profile?.updatedAt ?? user.id}
          user={user}
          profile={profile}
          onProfileSaved={setProfile}
        />
      </section>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-10">
          <div className="h-80 animate-pulse rounded-2xl border border-[#ebe2d8] bg-white dark:border-[#2e2621] dark:bg-[#1b1613]" />
        </div>
      }
    >
      <ProfilePageInner />
    </Suspense>
  );
}
