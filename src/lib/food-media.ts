export interface FoodMediaCrop {
  imageUrl: string;
  position: string;
  size: string;
  accentBg: string;
  label: string;
}

const CUISINE_MEDIA_MAP: Record<string, FoodMediaCrop> = {
  "south indian": {
    imageUrl: "/images/cuisine-grid-1.jpg",
    position: "0% 0%",
    size: "204% 204%",
    accentBg: "#ffe8d2",
    label: "South Indian specialty",
  },
  "north indian": {
    imageUrl: "/images/cuisine-grid-1.jpg",
    position: "100% 0%",
    size: "204% 204%",
    accentBg: "#ffe2c7",
    label: "North Indian specialty",
  },
  biryani: {
    imageUrl: "/images/cuisine-grid-1.jpg",
    position: "0% 100%",
    size: "204% 204%",
    accentBg: "#f9dfd0",
    label: "Aromatic Biryani",
  },
  chinese: {
    imageUrl: "/images/cuisine-grid-1.jpg",
    position: "100% 100%",
    size: "204% 204%",
    accentBg: "#f6e5d6",
    label: "Indo-Chinese wok dish",
  },
  "street food": {
    imageUrl: "/images/cuisine-grid-2.jpg",
    position: "0% 0%",
    size: "204% 204%",
    accentBg: "#ffebd8",
    label: "Indian street food",
  },
  healthy: {
    imageUrl: "/images/cuisine-grid-2.jpg",
    position: "100% 0%",
    size: "204% 204%",
    accentBg: "#edf4e6",
    label: "Healthy fresh bowl",
  },
  desserts: {
    imageUrl: "/images/cuisine-grid-2.jpg",
    position: "0% 100%",
    size: "204% 204%",
    accentBg: "#fff1d9",
    label: "Traditional Indian sweets",
  },
  seafood: {
    imageUrl: "/images/cuisine-grid-2.jpg",
    position: "100% 100%",
    size: "204% 204%",
    accentBg: "#fce6d8",
    label: "Coastal seafood",
  },
};

/**
 * Resolves a deterministic high-resolution studio food crop for a dish name
 * or cuisine without inventing any catalog data.
 */
export function resolveFoodMedia(
  dishName?: string,
  cuisine?: string
): FoodMediaCrop {
  const lowerDish = (dishName ?? "").toLowerCase();

  if (
    /\b(gulab|jamun|rasmalai|custard|dessert|sweet|mithai|halwa|kheer|brownie|payasam|chikki)\b/.test(
      lowerDish
    )
  ) {
    return CUISINE_MEDIA_MAP.desserts;
  }
  if (/\b(biryani|pulao|dum)\b/.test(lowerDish)) {
    return CUISINE_MEDIA_MAP.biryani;
  }
  if (
    /\b(dosa|idli|vada|uttapam|upma|pongal|appam|sambar)\b/.test(lowerDish)
  ) {
    return CUISINE_MEDIA_MAP["south indian"];
  }
  if (
    /\b(noodles|hakka|manchurian|fried rice|momos|chilli|schezwan|spring roll)\b/.test(
      lowerDish
    )
  ) {
    return CUISINE_MEDIA_MAP.chinese;
  }
  if (
    /\b(chaat|puri|tikki|pav|bhaji|vada pav|samosa|kachori|bhel)\b/.test(
      lowerDish
    )
  ) {
    return CUISINE_MEDIA_MAP["street food"];
  }
  if (/\b(fish|prawn|crab|seafood|surmai|pomfret|coastal)\b/.test(lowerDish)) {
    return CUISINE_MEDIA_MAP.seafood;
  }
  if (/\b(salad|quinoa|bowl|oats|sprout|grilled|millet)\b/.test(lowerDish)) {
    return CUISINE_MEDIA_MAP.healthy;
  }
  if (
    /\b(paneer|naan|roti|paratha|dal|makhani|butter chicken|tikka|curry|korma)\b/.test(
      lowerDish
    )
  ) {
    return CUISINE_MEDIA_MAP["north indian"];
  }

  const lowerCuisine = (cuisine ?? "").trim().toLowerCase();
  return CUISINE_MEDIA_MAP[lowerCuisine] ?? CUISINE_MEDIA_MAP["north indian"];
}

export const CUISINE_SHOWCASE = [
  { name: "South Indian", tag: "Dosa & Idli" },
  { name: "North Indian", tag: "Curries & Naan" },
  { name: "Biryani", tag: "Aromatic Rice" },
  { name: "Chinese", tag: "Wok & Noodles" },
  { name: "Street Food", tag: "Chaat & Pav" },
  { name: "Healthy", tag: "Fresh Bowls" },
  { name: "Desserts", tag: "Sweets & Mithai" },
  { name: "Seafood", tag: "Coastal Picks" },
] as const;
