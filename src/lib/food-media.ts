export interface FoodMediaCrop {
  imageUrl: string;
  fallbackUrl: string;
  accentBg: string;
  label: string;
}

export const FALLBACK_FOOD_IMAGE = "/images/hero-feast-photo.jpg";

export const CITY_HERO_IMAGES: Record<string, string> = {
  hyderabad: "/images/catalog/city-hyderabad.jpg",
  bengaluru: "/images/catalog/city-bengaluru.jpg",
  bangalore: "/images/catalog/city-bengaluru.jpg",
  mumbai: "/images/catalog/city-mumbai.jpg",
  pune: "/images/catalog/city-pune.jpg",
  chennai: "/images/catalog/city-chennai.jpg",
  delhi: "/images/catalog/city-delhi.jpg",
};

const CITY_RESTAURANT_POOLS: Record<string, Record<string, string[]>> = {
  hyderabad: {
    biryani: [
      "/images/catalog/city-hyderabad.jpg",
      "/images/catalog/cuisine-biryani.jpg",
      "/images/catalog/dish-jeera-rice-thali.jpg",
      "/images/catalog/dish-rogan-josh.jpg",
    ],
    "south indian": [
      "/images/catalog/city-hyderabad.jpg",
      "/images/catalog/dish-dosa-idli.jpg",
      "/images/catalog/dish-chettinad.jpg",
    ],
    "north indian": [
      "/images/catalog/dish-butter-curry-naan.jpg",
      "/images/catalog/dish-kadai-paneer.jpg",
      "/images/catalog/dish-rogan-josh.jpg",
    ],
    chinese: [
      "/images/catalog/dish-hakka-noodles.jpg",
      "/images/catalog/dish-chilli-paneer.jpg",
      "/images/catalog/dish-manchurian.jpg",
    ],
    "street food": [
      "/images/catalog/dish-misal-chaat.jpg",
      "/images/catalog/cuisine-street-food.jpg",
      "/images/catalog/dish-pav-bhaji.jpg",
    ],
    healthy: [
      "/images/catalog/dish-quinoa-salad.jpg",
      "/images/catalog/dish-millet-khichdi.jpg",
      "/images/catalog/cuisine-healthy.jpg",
    ],
    desserts: [
      "/images/catalog/dish-gulab-jamun.jpg",
      "/images/catalog/dish-rasmalai.jpg",
      "/images/catalog/cuisine-desserts.jpg",
    ],
    seafood: [
      "/images/catalog/dish-prawn-curry.jpg",
      "/images/catalog/dish-fish-fry.jpg",
      "/images/catalog/dish-crab-masala.jpg",
    ],
  },
  bengaluru: {
    "south indian": [
      "/images/catalog/city-bengaluru.jpg",
      "/images/catalog/dish-dosa-idli.jpg",
      "/images/catalog/cuisine-south-indian.jpg",
      "/images/catalog/dish-lemon-rice.jpg",
    ],
    biryani: [
      "/images/catalog/cuisine-biryani.jpg",
      "/images/catalog/city-bengaluru.jpg",
      "/images/catalog/dish-chettinad.jpg",
    ],
    healthy: [
      "/images/catalog/dish-quinoa-salad.jpg",
      "/images/catalog/cuisine-healthy.jpg",
      "/images/catalog/dish-millet-khichdi.jpg",
    ],
    desserts: [
      "/images/catalog/dish-rasmalai.jpg",
      "/images/catalog/dish-brownie-sweet.jpg",
      "/images/catalog/cuisine-desserts.jpg",
    ],
  },
  mumbai: {
    "street food": [
      "/images/catalog/city-mumbai.jpg",
      "/images/catalog/dish-pav-bhaji.jpg",
      "/images/catalog/dish-vada-pav.jpg",
      "/images/catalog/cuisine-street-food.jpg",
    ],
    seafood: [
      "/images/catalog/dish-fish-fry.jpg",
      "/images/catalog/dish-crab-masala.jpg",
      "/images/catalog/cuisine-seafood.jpg",
      "/images/catalog/city-mumbai.jpg",
    ],
    "north indian": [
      "/images/catalog/dish-butter-curry-naan.jpg",
      "/images/catalog/dish-kadai-paneer.jpg",
      "/images/catalog/city-mumbai.jpg",
    ],
  },
  pune: {
    "street food": [
      "/images/catalog/city-pune.jpg",
      "/images/catalog/dish-misal-chaat.jpg",
      "/images/catalog/dish-vada-pav.jpg",
      "/images/catalog/cuisine-street-food.jpg",
    ],
    "south indian": [
      "/images/catalog/city-pune.jpg",
      "/images/catalog/dish-dosa-idli.jpg",
      "/images/catalog/dish-lemon-rice.jpg",
    ],
    "north indian": [
      "/images/catalog/city-pune.jpg",
      "/images/catalog/dish-paratha-dal.jpg",
      "/images/catalog/dish-jeera-rice-thali.jpg",
    ],
  },
  chennai: {
    "south indian": [
      "/images/catalog/city-chennai.jpg",
      "/images/catalog/dish-chettinad.jpg",
      "/images/catalog/dish-lemon-rice.jpg",
      "/images/catalog/cuisine-south-indian.jpg",
    ],
    seafood: [
      "/images/catalog/cuisine-seafood.jpg",
      "/images/catalog/dish-fish-fry.jpg",
      "/images/catalog/city-chennai.jpg",
      "/images/catalog/dish-prawn-curry.jpg",
    ],
    biryani: [
      "/images/catalog/city-chennai.jpg",
      "/images/catalog/cuisine-biryani.jpg",
      "/images/catalog/dish-chettinad.jpg",
    ],
  },
  delhi: {
    "north indian": [
      "/images/catalog/city-delhi.jpg",
      "/images/catalog/dish-chole-bhature.jpg",
      "/images/catalog/dish-paratha-dal.jpg",
      "/images/catalog/dish-butter-curry-naan.jpg",
    ],
    "street food": [
      "/images/catalog/city-delhi.jpg",
      "/images/catalog/dish-chole-bhature.jpg",
      "/images/catalog/dish-misal-chaat.jpg",
      "/images/catalog/cuisine-street-food.jpg",
    ],
    chinese: [
      "/images/catalog/cuisine-chinese.jpg",
      "/images/catalog/dish-hakka-noodles.jpg",
      "/images/catalog/dish-manchurian.jpg",
      "/images/catalog/dish-chilli-paneer.jpg",
    ],
  },
};

const CUISINE_MEDIA_POOL: Record<
  string,
  { images: string[]; accentBg: string; label: string }
> = {
  "south indian": {
    images: [
      "/images/catalog/cuisine-south-indian.jpg",
      "/images/catalog/dish-dosa-idli.jpg",
      "/images/catalog/dish-chettinad.jpg",
      "/images/catalog/dish-lemon-rice.jpg",
    ],
    accentBg: "#ffe8d2",
    label: "South Indian specialty",
  },
  "north indian": {
    images: [
      "/images/catalog/cuisine-north-indian.jpg",
      "/images/catalog/dish-butter-curry-naan.jpg",
      "/images/catalog/dish-chole-bhature.jpg",
      "/images/catalog/dish-paratha-dal.jpg",
      "/images/catalog/dish-kadai-paneer.jpg",
      "/images/catalog/dish-rogan-josh.jpg",
    ],
    accentBg: "#ffe2c7",
    label: "North Indian specialty",
  },
  biryani: {
    images: [
      "/images/catalog/cuisine-biryani.jpg",
      "/images/catalog/city-hyderabad.jpg",
      "/images/catalog/dish-jeera-rice-thali.jpg",
      "/images/catalog/dish-rogan-josh.jpg",
    ],
    accentBg: "#f9dfd0",
    label: "Aromatic Biryani",
  },
  chinese: {
    images: [
      "/images/catalog/cuisine-chinese.jpg",
      "/images/catalog/dish-hakka-noodles.jpg",
      "/images/catalog/dish-manchurian.jpg",
      "/images/catalog/dish-chilli-paneer.jpg",
    ],
    accentBg: "#f6e5d6",
    label: "Indo-Chinese wok dish",
  },
  "street food": {
    images: [
      "/images/catalog/cuisine-street-food.jpg",
      "/images/catalog/dish-pav-bhaji.jpg",
      "/images/catalog/dish-vada-pav.jpg",
      "/images/catalog/dish-misal-chaat.jpg",
    ],
    accentBg: "#ffebd8",
    label: "Indian street food",
  },
  healthy: {
    images: [
      "/images/catalog/cuisine-healthy.jpg",
      "/images/catalog/dish-quinoa-salad.jpg",
      "/images/catalog/dish-millet-khichdi.jpg",
    ],
    accentBg: "#edf4e6",
    label: "Healthy fresh bowl",
  },
  desserts: {
    images: [
      "/images/catalog/cuisine-desserts.jpg",
      "/images/catalog/dish-gulab-jamun.jpg",
      "/images/catalog/dish-rasmalai.jpg",
      "/images/catalog/dish-brownie-sweet.jpg",
    ],
    accentBg: "#fff1d9",
    label: "Traditional Indian sweets",
  },
  seafood: {
    images: [
      "/images/catalog/cuisine-seafood.jpg",
      "/images/catalog/dish-fish-fry.jpg",
      "/images/catalog/dish-prawn-curry.jpg",
      "/images/catalog/dish-crab-masala.jpg",
    ],
    accentBg: "#fce6d8",
    label: "Coastal seafood",
  },
};

function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getVariantIndex(dishName: string, dishId?: string): number {
  let variantBonus = 0;
  const lower = dishName.toLowerCase();
  if (lower.includes("(large)")) variantBonus = 1;
  else if (lower.includes("(special)")) variantBonus = 2;
  else if (lower.includes("(combo)")) variantBonus = 3;
  else if (lower.includes("(regular)")) variantBonus = 0;

  if (!dishId) {
    return stableHash(dishName) + variantBonus;
  }
  return stableHash(dishId) + variantBonus;
}

/**
 * Resolves a visually distinct restaurant photo combining the restaurant's city,
 * cuisine, and stable ID so different restaurants and different cities display
 * varied, authentic photography.
 */
export function resolveRestaurantMedia(params: {
  restaurantId?: string;
  cuisine?: string;
  city?: string;
}): FoodMediaCrop {
  const cityKey = (params.city ?? "").trim().toLowerCase();
  const cuisineKey = (params.cuisine ?? "").trim().toLowerCase();

  const cityPool = CITY_RESTAURANT_POOLS[cityKey]?.[cuisineKey];
  const cuisineMeta =
    CUISINE_MEDIA_POOL[cuisineKey] ?? CUISINE_MEDIA_POOL["north indian"];
  const cityHero = CITY_HERO_IMAGES[cityKey];

  const pool =
    cityPool && cityPool.length > 0
      ? cityPool
      : cityHero
        ? [cityHero, ...cuisineMeta.images.filter((img) => img !== cityHero)]
        : cuisineMeta.images;

  const idx = params.restaurantId
    ? stableHash(`${params.restaurantId}:${cityKey}:${cuisineKey}`) % pool.length
    : 0;

  return {
    imageUrl: pool[idx] ?? FALLBACK_FOOD_IMAGE,
    fallbackUrl: FALLBACK_FOOD_IMAGE,
    accentBg: cuisineMeta.accentBg,
    label: params.city
      ? `${params.city} ${params.cuisine ?? "Restaurant"}`
      : cuisineMeta.label,
  };
}

const DISH_KEYWORD_POOLS: Array<{
  pattern: RegExp;
  images: string[];
  accentBg: string;
  label: string;
}> = [
  {
    pattern: /\bgulab\s*jamun\b/i,
    images: ["/images/catalog/dish-gulab-jamun.jpg", "/images/catalog/cuisine-desserts.jpg"],
    accentBg: "#fff1d9",
    label: "Gulab Jamun dessert",
  },
  {
    pattern: /\brasmalai\b|\bfruit\s*custard\b|\bcustard\b|\bkheer\b|\bpayasam\b/i,
    images: ["/images/catalog/dish-rasmalai.jpg", "/images/catalog/cuisine-desserts.jpg"],
    accentBg: "#fff1d9",
    label: "Creamy Indian dessert",
  },
  {
    pattern: /\bbrownie\b|\bchikki\b|\bhalwa\b|\bchocolate\b|\bmythai|\bmithai|\bdessert|\bsweet/i,
    images: ["/images/catalog/dish-brownie-sweet.jpg", "/images/catalog/cuisine-desserts.jpg"],
    accentBg: "#fff1d9",
    label: "Artisan Indian sweet",
  },
  {
    pattern: /\bprawn\b/i,
    images: ["/images/catalog/dish-prawn-curry.jpg", "/images/catalog/cuisine-seafood.jpg"],
    accentBg: "#fce6d8",
    label: "Coastal prawn curry",
  },
  {
    pattern: /\bcrab\b/i,
    images: ["/images/catalog/dish-crab-masala.jpg", "/images/catalog/cuisine-seafood.jpg"],
    accentBg: "#fce6d8",
    label: "Spiced crab masala",
  },
  {
    pattern: /\bfish\b|\bsurmai\b|\bpomfret\b|\bcoastal\b/i,
    images: ["/images/catalog/dish-fish-fry.jpg", "/images/catalog/cuisine-seafood.jpg"],
    accentBg: "#fce6d8",
    label: "Coastal seafood specialty",
  },
  {
    pattern: /\bmillet\b|\bkhichdi\b/i,
    images: ["/images/catalog/dish-millet-khichdi.jpg", "/images/catalog/cuisine-healthy.jpg"],
    accentBg: "#edf4e6",
    label: "Wholesome millet khichdi",
  },
  {
    pattern: /\bquinoa\b|\bsalad\b|\bsprout\b|\bgrilled\b|\bbowl\b|\boats\b/i,
    images: ["/images/catalog/dish-quinoa-salad.jpg", "/images/catalog/cuisine-healthy.jpg"],
    accentBg: "#edf4e6",
    label: "Fresh healthy bowl",
  },
  {
    pattern: /\bnoodles\b|\bhakka\b/i,
    images: ["/images/catalog/dish-hakka-noodles.jpg", "/images/catalog/cuisine-chinese.jpg"],
    accentBg: "#f6e5d6",
    label: "Wok-tossed noodles",
  },
  {
    pattern: /\bmanchurian\b|\bkung\s*pao\b/i,
    images: ["/images/catalog/dish-manchurian.jpg", "/images/catalog/cuisine-chinese.jpg"],
    accentBg: "#f6e5d6",
    label: "Crispy Indo-Chinese stir fry",
  },
  {
    pattern: /\bchilli\b|\bschezwan\b|\bfried\s*rice\b|\bmomos\b|\bspring\s*roll\b/i,
    images: ["/images/catalog/dish-chilli-paneer.jpg", "/images/catalog/cuisine-chinese.jpg"],
    accentBg: "#f6e5d6",
    label: "Spiced Indo-Chinese specialty",
  },
  {
    pattern: /\bpav\s*bhaji\b/i,
    images: ["/images/catalog/dish-pav-bhaji.jpg", "/images/catalog/city-mumbai.jpg"],
    accentBg: "#ffebd8",
    label: "Buttery Pav Bhaji",
  },
  {
    pattern: /\bvada\s*pav\b/i,
    images: ["/images/catalog/dish-vada-pav.jpg", "/images/catalog/city-mumbai.jpg"],
    accentBg: "#ffebd8",
    label: "Mumbai Vada Pav",
  },
  {
    pattern: /\bdabeli\b|\bbhel\b|\bpani\s*puri\b|\bchaat\b|\bkathi\b|\bsamosa\b|\btikki\b|\bkachori\b/i,
    images: [
      "/images/catalog/dish-misal-chaat.jpg",
      "/images/catalog/cuisine-street-food.jpg",
      "/images/catalog/city-pune.jpg",
    ],
    accentBg: "#ffebd8",
    label: "Street food snack",
  },
  {
    pattern: /\bchettinad\b/i,
    images: ["/images/catalog/dish-chettinad.jpg", "/images/catalog/city-chennai.jpg"],
    accentBg: "#ffe8d2",
    label: "Chettinad spice roast",
  },
  {
    pattern: /\blemon\s*rice\b/i,
    images: ["/images/catalog/dish-lemon-rice.jpg", "/images/catalog/city-chennai.jpg"],
    accentBg: "#ffe8d2",
    label: "Tangy South Indian rice",
  },
  {
    pattern: /\bdosa\b|\bidli\b|\bvada\b|\bupma\b|\butt?apam\b|\bpongal\b|\bsambar\b/i,
    images: [
      "/images/catalog/dish-dosa-idli.jpg",
      "/images/catalog/city-bengaluru.jpg",
      "/images/catalog/cuisine-south-indian.jpg",
    ],
    accentBg: "#ffe8d2",
    label: "South Indian tiffin",
  },
  {
    pattern: /\bchole\b|\bbhature\b/i,
    images: ["/images/catalog/dish-chole-bhature.jpg", "/images/catalog/city-delhi.jpg"],
    accentBg: "#ffe2c7",
    label: "Delhi Chole Bhature",
  },
  {
    pattern: /\bparatha\b|\bdal\b|\bmakhani\b/i,
    images: ["/images/catalog/dish-paratha-dal.jpg", "/images/catalog/city-delhi.jpg"],
    accentBg: "#ffe2c7",
    label: "Homestyle North Indian meal",
  },
  {
    pattern: /\brogan\s*josh\b/i,
    images: ["/images/catalog/dish-rogan-josh.jpg", "/images/catalog/cuisine-north-indian.jpg"],
    accentBg: "#ffe2c7",
    label: "Kashmiri Rogan Josh",
  },
  {
    pattern: /\bkadai\b|\bpaneer\s*butter\b|\bbutter\s*paneer\b/i,
    images: ["/images/catalog/dish-kadai-paneer.jpg", "/images/catalog/cuisine-north-indian.jpg"],
    accentBg: "#ffe2c7",
    label: "Spiced Paneer specialty",
  },
  {
    pattern: /\bbutter\s*chicken\b|\bnaan\b|\broti\b|\btikka\b|\bcurry\b|\bkorma\b/i,
    images: ["/images/catalog/dish-butter-curry-naan.jpg", "/images/catalog/cuisine-north-indian.jpg"],
    accentBg: "#ffe2c7",
    label: "North Indian curry and naan",
  },
  {
    pattern: /\bjeera\s*rice\b|\bthali\b/i,
    images: ["/images/catalog/dish-jeera-rice-thali.jpg", "/images/catalog/city-pune.jpg"],
    accentBg: "#ffe2c7",
    label: "Classic Indian thali meal",
  },
  {
    pattern: /\bbiryani\b|\bpulao\b|\bdum\b/i,
    images: [
      "/images/catalog/cuisine-biryani.jpg",
      "/images/catalog/city-hyderabad.jpg",
      "/images/catalog/dish-jeera-rice-thali.jpg",
      "/images/catalog/dish-rogan-josh.jpg",
    ],
    accentBg: "#f9dfd0",
    label: "Aromatic Biryani",
  },
];

/**
 * Resolves a deterministic high-resolution food photograph for a dish,
 * restaurant, cuisine, or city with a reliable local fallback.
 */
export function resolveFoodMedia(
  dishName?: string,
  cuisine?: string,
  options?: { dishId?: string; restaurantId?: string; city?: string }
): FoodMediaCrop {
  if (!dishName && (options?.restaurantId || options?.city || cuisine)) {
    return resolveRestaurantMedia({
      restaurantId: options?.restaurantId,
      cuisine,
      city: options?.city,
    });
  }

  const name = (dishName ?? "").trim();
  const variantIdx = getVariantIndex(name, options?.dishId);

  for (const rule of DISH_KEYWORD_POOLS) {
    if (rule.pattern.test(name)) {
      const idx = variantIdx % rule.images.length;
      return {
        imageUrl: rule.images[idx] ?? FALLBACK_FOOD_IMAGE,
        fallbackUrl: FALLBACK_FOOD_IMAGE,
        accentBg: rule.accentBg,
        label: name || rule.label,
      };
    }
  }

  const lowerCuisine = (cuisine ?? "").trim().toLowerCase();
  const fallbackPool =
    CUISINE_MEDIA_POOL[lowerCuisine] ?? CUISINE_MEDIA_POOL["north indian"];
  const idx = variantIdx % fallbackPool.images.length;

  return {
    imageUrl: fallbackPool.images[idx] ?? FALLBACK_FOOD_IMAGE,
    fallbackUrl: FALLBACK_FOOD_IMAGE,
    accentBg: fallbackPool.accentBg,
    label: name || fallbackPool.label,
  };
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
