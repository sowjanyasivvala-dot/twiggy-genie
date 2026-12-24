import fs from "node:fs";
import path from "node:path";
import type { VegType } from "@/generated/prisma/enums";
import type { OfficialIntent } from "@/schemas/dataset";
import type {
  BudgetTier,
  ExtractedPreferences,
  MealType,
  ParsedIntent,
  SpicePreference,
} from "@/types/recommendation";

const CITY_ALIASES: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(bengaluru|bangalore|blr)\b/i, canonical: "Bengaluru" },
  { pattern: /\b(mumbai|bombay)\b/i, canonical: "Mumbai" },
  { pattern: /\b(new\s+delhi|delhi|ncr)\b/i, canonical: "Delhi" },
  { pattern: /\b(hyderabad|hyd)\b/i, canonical: "Hyderabad" },
  { pattern: /\b(pune)\b/i, canonical: "Pune" },
  { pattern: /\b(chennai|madras)\b/i, canonical: "Chennai" },
];

const CUISINE_ALIASES: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(south\s+indian|dosa|idli|vada|upma|sambar)\b/i, canonical: "South Indian" },
  { pattern: /\b(north\s+indian|punjabi|paratha|bhature|dal\s+makhani|rogan\s+josh|butter\s+chicken|kadai\s+paneer)\b/i, canonical: "North Indian" },
  { pattern: /\b(chinese|hakka|noodles|manchurian|schezwan|kung\s+pao|fried\s+rice|chilli\s+paneer)\b/i, canonical: "Chinese" },
  { pattern: /\b(biryani)\b/i, canonical: "Biryani" },
  { pattern: /\b(street\s+food|chaat|pani\s+puri|bhel\s+puri|pav\s+bhaji|vada\s+pav|dabeli|kathi\s+roll)\b/i, canonical: "Street Food" },
  { pattern: /\b(healthy|salad|quinoa|millet|khichdi|sprouts|nutritious|fitness|high\s+protein)\b/i, canonical: "Healthy" },
  { pattern: /\b(desserts?|sweets?|mithai|brownie|gulab\s+jamun|rasmalai|custard|chikki)\b/i, canonical: "Desserts" },
  { pattern: /\b(seafood|coastal|prawn|prawns|crab|fish)\b/i, canonical: "Seafood" },
];

const FOOD_KEYWORD_PATTERNS: Array<{ pattern: RegExp; keyword: string }> = [
  { pattern: /\bmysore\s+masala\s+dosa\b/i, keyword: "Mysore Masala Dosa" },
  { pattern: /\bmasala\s+dosa\b/i, keyword: "Masala Dosa" },
  { pattern: /\bdosa\b/i, keyword: "Dosa" },
  { pattern: /\bidli(\s+sambar)?\b/i, keyword: "Idli" },
  { pattern: /\bvada(\s+pav)?\b/i, keyword: "Vada" },
  { pattern: /\bupma\b/i, keyword: "Upma" },
  { pattern: /\blemon\s+rice\b/i, keyword: "Lemon Rice" },
  { pattern: /\bchettinad\b/i, keyword: "Chettinad" },
  { pattern: /\bbiryani\b/i, keyword: "Biryani" },
  { pattern: /\bpaneer\b/i, keyword: "Paneer" },
  { pattern: /\bbutter\s+chicken\b/i, keyword: "Butter Chicken" },
  { pattern: /\bchicken\b/i, keyword: "Chicken" },
  { pattern: /\bmutton\b/i, keyword: "Mutton" },
  { pattern: /\bparatha\b/i, keyword: "Paratha" },
  { pattern: /\bchole\b/i, keyword: "Chole" },
  { pattern: /\bdal\s+makhani\b/i, keyword: "Dal Makhani" },
  { pattern: /\brogan\s+josh\b/i, keyword: "Rogan Josh" },
  { pattern: /\bjeera\s+rice\b/i, keyword: "Jeera Rice" },
  { pattern: /\bnoodles\b/i, keyword: "Noodles" },
  { pattern: /\bmanchurian\b/i, keyword: "Manchurian" },
  { pattern: /\bfried\s+rice\b/i, keyword: "Fried Rice" },
  { pattern: /\bschezwan\b/i, keyword: "Schezwan" },
  { pattern: /\bkung\s+pao\b/i, keyword: "Kung Pao" },
  { pattern: /\bpav\s+bhaji\b/i, keyword: "Pav Bhaji" },
  { pattern: /\bpani\s+puri\b/i, keyword: "Pani Puri" },
  { pattern: /\bbhel\s+puri\b/i, keyword: "Bhel Puri" },
  { pattern: /\bdabeli\b/i, keyword: "Dabeli" },
  { pattern: /\bkathi\s+roll\b/i, keyword: "Kathi Roll" },
  { pattern: /\bsalad\b/i, keyword: "Salad" },
  { pattern: /\bquinoa\b/i, keyword: "Quinoa" },
  { pattern: /\bkhichdi\b/i, keyword: "Khichdi" },
  { pattern: /\bsprouts\b/i, keyword: "Sprouts" },
  { pattern: /\bbowl\b/i, keyword: "Bowl" },
  { pattern: /\bbrownie\b/i, keyword: "Brownie" },
  { pattern: /\bgulab\s+jamun\b/i, keyword: "Gulab Jamun" },
  { pattern: /\brasmalai\b/i, keyword: "Rasmalai" },
  { pattern: /\bcustard\b/i, keyword: "Custard" },
  { pattern: /\bchikki\b/i, keyword: "Chikki" },
  { pattern: /\bprawn(s)?\b/i, keyword: "Prawn" },
  { pattern: /\bcrab\b/i, keyword: "Crab" },
  { pattern: /\bfish\b/i, keyword: "Fish" },
  { pattern: /\bthali\b/i, keyword: "Thali" },
];

const ALLERGEN_PATTERNS: Array<{ pattern: RegExp; canonical: string }> = [
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+peanuts?\b|\bpeanut[\s-]free\b/i,
    canonical: "peanut",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+(tree[\s_]?nuts?|nuts?|almonds?|cashews?)\b|\b(tree[\s_]?nut|nut)[\s-]free\b/i,
    canonical: "tree_nut",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+(dairy|milk|lactose)\b|\bdairy[\s-]free\b/i,
    canonical: "dairy",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+(gluten|wheat)\b|\bgluten[\s-]free\b/i,
    canonical: "gluten",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+soy\b|\bsoy[\s-]free\b/i,
    canonical: "soy",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+eggs?\b|\begg[\s-]free\b|\beggless\b/i,
    canonical: "egg",
  },
  {
    pattern: /\b(no|without|avoid|free\s+of|allergic\s+to)\s+(shellfish|prawns?|shrimp|crab)\b|\bshellfish[\s-]free\b/i,
    canonical: "shellfish",
  },
];

const WORD_NUMBER_MAP: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

let cachedCatalogIntents: OfficialIntent[] | null = null;

function getCatalogIntents(): OfficialIntent[] {
  if (cachedCatalogIntents) {
    return cachedCatalogIntents;
  }
  try {
    const filePath = path.resolve(process.cwd(), "data", "intents.json");
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as OfficialIntent[];
    cachedCatalogIntents = Array.isArray(parsed) ? parsed : [];
  } catch {
    cachedCatalogIntents = [];
  }
  return cachedCatalogIntents;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1);
}

/**
 * Matches a natural-language query against the official 40-intent catalog
 * to anchor intent classification and confidence.
 */
export function findMatchingCatalogIntents(
  query: string,
  limit = 3
): OfficialIntent[] {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) {
    return [];
  }

  const intents = getCatalogIntents();
  const scored = intents
    .map((intent) => {
      const intentTokens = tokenize(intent.text);
      const overlap = intentTokens.filter((t) => queryTokens.has(t)).length;
      const unionSize = new Set([...queryTokens, ...intentTokens]).size;
      const score = unionSize > 0 ? overlap / unionSize : 0;
      return { intent, score, overlap };
    })
    .filter((entry) => entry.overlap > 0)
    .sort((a, b) => b.score - a.score || b.overlap - a.overlap);

  return scored.slice(0, limit).map((entry) => entry.intent);
}

function extractBudget(query: string): {
  maxBudget: number | null;
  budgetTier: BudgetTier | null;
} {
  let maxBudget: number | null = null;

  const explicitBudgetMatch = query.match(
    /\b(?:under|below|less\s+than|within|max(?:imum)?|up\s*to|upto|budget(?:\s+of)?|around)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})\b/i
  );
  if (explicitBudgetMatch) {
    maxBudget = Number.parseInt(explicitBudgetMatch[1], 10);
  } else {
    const currencyMatch = query.match(/(?:₹|rs\.?|inr)\s*(\d{2,5})\b/i);
    if (currencyMatch) {
      maxBudget = Number.parseInt(currencyMatch[1], 10);
    }
  }

  let budgetTier: BudgetTier | null = null;
  if (
    /\b(affordable|cheap|budget|pocket[\s-]friendly|inexpensive|economical)\b/i.test(
      query
    )
  ) {
    budgetTier = "affordable";
  } else if (/\b(premium|fine\s+dining|luxury|upscale)\b/i.test(query)) {
    budgetTier = "premium";
  } else if (maxBudget !== null) {
    budgetTier = maxBudget <= 220 ? "affordable" : maxBudget <= 400 ? "moderate" : "premium";
  }

  return { maxBudget, budgetTier };
}

function extractPartySize(query: string): number | null {
  const numericMatch = query.match(
    /\b(?:for|serves?|make\s+it)\s+(\d{1,2})(?:\s+(?:people|persons|pax|guests?))?\b/i
  );
  if (numericMatch) {
    const parsed = Number.parseInt(numericMatch[1], 10);
    if (parsed >= 1 && parsed <= 50) {
      return parsed;
    }
  }

  const countBeforePeople = query.match(
    /\b(\d{1,2})\s+(?:people|persons|pax|guests?)\b/i
  );
  if (countBeforePeople) {
    const parsed = Number.parseInt(countBeforePeople[1], 10);
    if (parsed >= 1 && parsed <= 50) {
      return parsed;
    }
  }

  const wordMatch = query.match(
    /\b(?:for|make\s+it)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i
  );
  if (wordMatch) {
    return WORD_NUMBER_MAP[wordMatch[1].toLowerCase()] ?? null;
  }

  const wordBeforePeople = query.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:people|persons|pax|guests?)\b/i
  );
  if (wordBeforePeople) {
    return WORD_NUMBER_MAP[wordBeforePeople[1].toLowerCase()] ?? null;
  }

  return null;
}

function extractMealType(query: string): MealType | null {
  if (/\bbreakfast\b|\bmorning\b/i.test(query)) return "breakfast";
  if (/\blunch\b/i.test(query)) return "lunch";
  if (/\bdinner\b|\btonight\b|\bsupper\b/i.test(query)) return "dinner";
  if (/\bsnacks?\b|\bevening\s+snack\b|\bchaat\b/i.test(query)) return "snack";
  if (/\bdesserts?\b|\bsweets?\b|\bmithai\b/i.test(query)) return "dessert";
  return null;
}

function extractSpicePreference(query: string): SpicePreference | null {
  if (/\b(very\s+spicy|extra\s+spicy|super\s+spicy|fiery)\b/i.test(query)) {
    return "very_spicy";
  }
  if (/\b(spicy|hot|schezwan|teekha|masaledar)\b/i.test(query)) {
    return "spicy";
  }
  if (/\b(medium\s+spic(?:e|y)|moderately\s+spicy)\b/i.test(query)) {
    return "medium";
  }
  if (
    /\b(mild|less\s+spicy|not\s+spicy|non[\s-]spicy|light)\b/i.test(query)
  ) {
    return "mild";
  }
  return null;
}

function extractDietAndAllergens(
  query: string,
  profile?: {
    diet?: "veg" | "egg" | "nonveg" | "jain";
    allergens?: string[];
  }
): {
  vegType: VegType | null;
  jainFriendly: boolean | null;
  excludedAllergens: string[];
  dietaryTags: string[];
} {
  const excludedAllergens = new Set<string>(
    (profile?.allergens ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean)
  );
  const dietaryTags = new Set<string>();

  for (const rule of ALLERGEN_PATTERNS) {
    if (rule.pattern.test(query)) {
      excludedAllergens.add(rule.canonical);
    }
  }

  let vegType: VegType | null = null;
  let jainFriendly: boolean | null = null;

  if (/\bjain\b/i.test(query) || profile?.diet === "jain") {
    vegType = "veg";
    jainFriendly = true;
    dietaryTags.add("jain");
    dietaryTags.add("vegetarian");
  } else if (/\bvegan\b/i.test(query)) {
    vegType = "veg";
    excludedAllergens.add("dairy");
    excludedAllergens.add("egg");
    dietaryTags.add("vegan");
    dietaryTags.add("vegetarian");
  } else if (
    /\b(non[\s-]?veg(?:etarian)?)\b/i.test(query) ||
    profile?.diet === "nonveg"
  ) {
    vegType = "nonveg";
    dietaryTags.add("non-vegetarian");
  } else if (/\b(vegetarian|pure\s+veg|veg)\b/i.test(query) || profile?.diet === "veg") {
    vegType = "veg";
    dietaryTags.add("vegetarian");
  }

  // Only infer nonveg/egg from dish ingredients when user did not explicitly request veg/jain
  // and is not stating an egg/shellfish allergy.
  if (vegType === null) {
    if (
      /\b(chicken|mutton|chettinad|butter\s+chicken|rogan\s+josh|prawn|crab|fish)\b/i.test(
        query
      )
    ) {
      vegType = "nonveg";
    } else if (
      (/\begg(\s+biryani|\s+fried\s+rice)?\b/i.test(query) &&
        !excludedAllergens.has("egg")) ||
      profile?.diet === "egg"
    ) {
      vegType = "egg";
    }
  }

  if (/\bhealthy\b|\blow\s+calorie\b|\bnutritious\b/i.test(query)) {
    dietaryTags.add("healthy");
  }
  if (excludedAllergens.has("gluten")) {
    dietaryTags.add("gluten-free");
  }
  if (excludedAllergens.has("dairy")) {
    dietaryTags.add("dairy-free");
  }

  return {
    vegType,
    jainFriendly,
    excludedAllergens: [...excludedAllergens],
    dietaryTags: [...dietaryTags],
  };
}

function extractMaxPrepMinutes(query: string): number | null {
  const prepMatch = query.match(
    /\b(?:in|under|within)\s+(\d{1,3})\s*(?:mins?|minutes?)\b/i
  );
  if (prepMatch) {
    return Number.parseInt(prepMatch[1], 10);
  }
  if (/\b(quick|fast|express)\b/i.test(query)) {
    return 20;
  }
  return null;
}

/**
 * Parses a natural-language food request into structured preferences and intent metadata.
 */
export function parseNaturalLanguageRequest(
  query: string,
  profile?: {
    diet?: "veg" | "egg" | "nonveg" | "jain";
    allergens?: string[];
    city?: string;
    maxBudget?: number;
  }
): {
  parsedIntent: ParsedIntent;
  extractedPreferences: ExtractedPreferences;
} {
  const normalizedQuery = query.trim();

  let city: string | null = profile?.city ?? null;
  for (const alias of CITY_ALIASES) {
    if (alias.pattern.test(normalizedQuery)) {
      city = alias.canonical;
      break;
    }
  }

  const cuisines: string[] = [];
  for (const alias of CUISINE_ALIASES) {
    if (alias.pattern.test(normalizedQuery) && !cuisines.includes(alias.canonical)) {
      cuisines.push(alias.canonical);
    }
  }

  const foodKeywords: string[] = [];
  for (const entry of FOOD_KEYWORD_PATTERNS) {
    if (
      entry.pattern.test(normalizedQuery) &&
      !foodKeywords.includes(entry.keyword)
    ) {
      foodKeywords.push(entry.keyword);
    }
  }

  const mealType = extractMealType(normalizedQuery);
  if (mealType === "dessert" && !cuisines.includes("Desserts")) {
    cuisines.push("Desserts");
  }

  const { vegType, jainFriendly, excludedAllergens, dietaryTags } =
    extractDietAndAllergens(normalizedQuery, profile);
  const { maxBudget: parsedBudget, budgetTier } = extractBudget(normalizedQuery);
  const maxBudget = parsedBudget ?? profile?.maxBudget ?? null;
  const spicePreference = extractSpicePreference(normalizedQuery);
  const partySize = extractPartySize(normalizedQuery);
  const maxPrepMinutes = extractMaxPrepMinutes(normalizedQuery);

  const extractedPreferences: ExtractedPreferences = {
    foodKeywords,
    cuisines,
    vegType,
    jainFriendly,
    excludedAllergens,
    maxBudget,
    budgetTier,
    spicePreference,
    mealType,
    city,
    dietaryTags,
    partySize,
    maxPrepMinutes,
  };

  const signalCount = [
    foodKeywords.length > 0,
    cuisines.length > 0,
    vegType !== null,
    jainFriendly === true,
    excludedAllergens.length > 0,
    maxBudget !== null,
    budgetTier !== null,
    spicePreference !== null,
    mealType !== null,
    city !== null,
  ].filter(Boolean).length;

  const catalogMatches = findMatchingCatalogIntents(normalizedQuery);
  const catalogSuggestsClarification =
    catalogMatches.length > 0 &&
    Boolean(catalogMatches[0].expect?.asks_clarifying_question) &&
    signalCount === 0;

  const isAmbiguous = signalCount === 0 || catalogSuggestsClarification;

  let label = "discover_food";
  if (isAmbiguous) {
    label = "clarify_request";
  } else if (mealType === "dessert") {
    label = "find_desserts";
  } else if (mealType !== null) {
    label = `find_${mealType}`;
  } else if (cuisines.length > 0 || foodKeywords.length > 0) {
    label = "find_cuisine_or_dish";
  } else if (vegType !== null || excludedAllergens.length > 0) {
    label = "find_dietary_match";
  } else if (maxBudget !== null || budgetTier !== null) {
    label = "find_budget_friendly";
  }

  const clarifyingQuestion = isAmbiguous
    ? "Could you share what cuisine, dietary preference (veg/non-veg/Jain), budget, or city you have in mind?"
    : null;

  const confidence = isAmbiguous
    ? 0.35
    : Math.min(0.98, Number((0.55 + signalCount * 0.08).toFixed(2)));

  const parsedIntent: ParsedIntent = {
    label,
    confidence,
    matchedCatalogIntentIds: catalogMatches.map((m) => m.id),
    isAmbiguous,
    clarifyingQuestion,
  };

  return { parsedIntent, extractedPreferences };
}
