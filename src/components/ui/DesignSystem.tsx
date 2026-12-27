"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Minus, Plus, Star } from "lucide-react";
import type { VegType } from "@/generated/prisma/enums";
import { resolveFoodMedia } from "@/lib/food-media";

export const uiClasses = {
  cardSurface:
    "rounded-2xl border border-[#ebe2d8] bg-white shadow-[0_6px_20px_rgba(82,41,16,0.06)] transition-all duration-200 dark:border-[#2e2621] dark:bg-[#1b1613]",
  cardInteractive:
    "rounded-2xl border border-[#ebe2d8] bg-white shadow-[0_6px_20px_rgba(82,41,16,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f8b08b] hover:shadow-[0_12px_28px_rgba(145,64,13,0.1)] dark:border-[#2e2621] dark:bg-[#1b1613] dark:hover:border-[#ea4c16]/60",
  primaryBtn:
    "inline-flex items-center justify-center gap-2 rounded-xl bg-[#ea4c16] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-all hover:bg-[#c93809] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
  secondaryBtn:
    "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e3d9cf] bg-white px-3.5 py-2 text-xs font-semibold text-[#231a16] transition-colors hover:border-[#f8b08b] hover:bg-[#fff6ec] hover:text-[#c93809] dark:border-[#342a24] dark:bg-[#231c18] dark:text-[#faf5ef] dark:hover:border-[#ea4c16]/60",
  inputField:
    "w-full rounded-xl border border-[#dcd2c8] bg-[#fcf8f3] px-3.5 py-2.5 text-sm text-[#231a16] placeholder:text-[#8b7e76] transition-colors focus:border-[#ea4c16] focus:bg-white focus:outline-none dark:border-[#382e28] dark:bg-[#120f0d] dark:text-[#faf5ef] dark:placeholder:text-[#8f827a]",
} as const;

const VEG_STYLE_META: Record<
  VegType,
  { label: string; border: string; ink: string; isTriangle?: boolean }
> = {
  veg: {
    label: "Veg",
    border: "border-emerald-700",
    ink: "bg-emerald-700",
  },
  egg: {
    label: "Egg",
    border: "border-amber-600",
    ink: "bg-amber-600",
  },
  nonveg: {
    label: "Non-veg",
    border: "border-rose-700",
    ink: "bg-rose-700",
    isTriangle: true,
  },
};

export function VegIndicator({
  vegType,
  showLabel = true,
}: {
  vegType: VegType;
  showLabel?: boolean;
}) {
  const meta = VEG_STYLE_META[vegType];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4a3e38] dark:text-[#d4c8c0]"
      title={meta.label}
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-[1.5px] bg-white dark:bg-[#1b1613] ${meta.border}`}
      >
        {meta.isTriangle ? (
          <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-rose-700" />
        ) : (
          <span className={`h-2 w-2 rounded-full ${meta.ink}`} />
        )}
      </span>
      {showLabel && <span>{meta.label}</span>}
    </span>
  );
}

export function RatingBadge({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
      <Star className="h-3.5 w-3.5 fill-current text-emerald-600 dark:text-emerald-400" />
      {rating.toFixed(1)}
    </span>
  );
}

function FoodPhotoImage({
  src,
  fallbackUrl,
  alt,
}: {
  src: string;
  fallbackUrl: string;
  alt: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const activeSrc = failedSrc === src ? fallbackUrl : src;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={activeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (activeSrc !== fallbackUrl) {
          setFailedSrc(src);
        }
      }}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
    />
  );
}

export function FoodPhoto({
  dishName,
  cuisine,
  city,
  restaurantId,
  dishId,
  className = "",
  children,
}: {
  dishName?: string;
  cuisine?: string;
  city?: string;
  restaurantId?: string;
  dishId?: string;
  className?: string;
  children?: ReactNode;
}) {
  const crop = resolveFoodMedia(dishName, cuisine, {
    dishId,
    restaurantId,
    city,
  });

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ backgroundColor: crop.accentBg }}
    >
      <FoodPhotoImage
        src={crop.imageUrl}
        fallbackUrl={crop.fallbackUrl}
        alt={dishName ? `${dishName} photo` : crop.label}
      />
      {children}
    </div>
  );
}

export function QuantityStepper({
  itemName,
  quantity,
  busy,
  disabledAdd = false,
  disabledLabel = "Closed",
  onAdd,
  onChangeQuantity,
  compact = false,
}: {
  itemName: string;
  quantity: number;
  busy: boolean;
  disabledAdd?: boolean;
  disabledLabel?: string;
  onAdd: () => void;
  onChangeQuantity: (nextQuantity: number) => void;
  compact?: boolean;
}) {
  if (quantity > 0) {
    return (
      <div
        className={`inline-flex items-center rounded-xl border border-[#f8b08b] bg-[#fff4ed] dark:border-[#ea4c16]/60 dark:bg-[#2c1a12] ${
          compact ? "h-8" : "h-9"
        }`}
      >
        <button
          type="button"
          disabled={busy}
          onClick={() => onChangeQuantity(quantity - 1)}
          aria-label={`Decrease ${itemName}`}
          className="inline-flex h-full items-center justify-center rounded-l-xl px-2.5 text-[#c93809] transition-colors hover:bg-[#ffe5d6] disabled:opacity-40 dark:text-[#ff9c73] dark:hover:bg-[#3d2317]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[2rem] text-center text-xs font-extrabold text-[#231a16] dark:text-[#faf5ef]">
          {busy ? <Loader2 className="mx-auto h-3 w-3 animate-spin" /> : quantity}
        </span>
        <button
          type="button"
          disabled={busy || disabledAdd}
          onClick={() => onChangeQuantity(quantity + 1)}
          aria-label={`Increase ${itemName}`}
          className="inline-flex h-full items-center justify-center rounded-r-xl px-2.5 text-[#c93809] transition-colors hover:bg-[#ffe5d6] disabled:opacity-40 dark:text-[#ff9c73] dark:hover:bg-[#3d2317]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={busy || disabledAdd}
      onClick={onAdd}
      className={`inline-flex items-center gap-1.5 rounded-xl border border-[#f8b08b] bg-[#fff4ed] font-bold text-[#c93809] transition-all hover:border-[#ea4c16] hover:bg-[#ea4c16] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#ea4c16]/50 dark:bg-[#2c1a12] dark:text-[#ff9c73] dark:hover:bg-[#ea4c16] dark:hover:text-white ${
        compact ? "px-3 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
      }`}
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Plus className="h-3.5 w-3.5" />
      )}
      {disabledAdd ? disabledLabel : compact ? "Add" : "Add to Cart"}
    </button>
  );
}
