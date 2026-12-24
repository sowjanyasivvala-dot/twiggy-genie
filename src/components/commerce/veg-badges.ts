export const VEG_BADGE_STYLES: Record<
  "veg" | "egg" | "nonveg",
  { label: string; dotClass: string; badgeClass: string }
> = {
  veg: {
    label: "Veg",
    dotClass: "bg-emerald-600",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  egg: {
    label: "Egg",
    dotClass: "bg-amber-500",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  nonveg: {
    label: "Non-veg",
    dotClass: "bg-rose-600",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
};
