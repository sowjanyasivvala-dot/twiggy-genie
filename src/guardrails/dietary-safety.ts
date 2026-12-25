import type { RecommendRequest } from "@/schemas/recommendation";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";
import type { MenuDish } from "@/types/commerce";
import type {
  ExtractedPreferences,
  MealType,
  RecommendationItem,
} from "@/types/recommendation";

export type DietConstraint = "veg" | "egg" | "nonveg" | "jain";

export interface LockedTurnConstraints {
  city: string | null;
  diet: DietConstraint | null;
  allergens: string[];
  maxBudget: number | null;
  cuisines: string[];
  mealType: MealType | null;
  foodKeywords: string[];
  hasAllergenConflict?: boolean;
}

export interface ConstraintChangeApproval {
  budgetApproved: boolean;
  categoryApproved: boolean;
  cityApproved: boolean;
  dietApproved: boolean;
}

const BUDGET_RELAXATION_APPROVAL_REGEX =
  /\b(increase|raise|higher|expand|remove|drop|ignore|any|no|change|adjust|flexible)\b.*\bbudget\b|\bbudget\b.*\b(higher|increase|raise|flexible|ok|okay|fine|more|limit)\b|\b(yes|sure|okay|ok|go ahead|please)\b.*\b(increase|raise|higher|budget|more)\b/i;

const CATEGORY_RELAXATION_APPROVAL_REGEX =
  /\b(other|another|different|any|explore|switch|change|relax)\s+(?:food\s+)?(?:category|categories|cuisine|cuisines|options?|type)\b|\b(yes|sure|okay|ok)\b.*\b(explore|another|other|switch|try\s+something\s+else)\b/i;

const CITY_RELAXATION_APPROVAL_REGEX =
  /\b(other|another|different|any|all|switch|change)\s+cit(?:y|ies)\b/i;

const DIET_RELAXATION_APPROVAL_REGEX =
  /\b(any\s+diet|switch\s+to\s+non[\s-]?veg|include\s+(?:egg|meat|non[\s-]?veg)|relax\s+diet)\b/i;

const DESSERT_NAME_REGEX =
  /\b(dessert|sweet|mithai|gulab\s*jamun|rasmalai|custard|halwa|kheer|brownie|payasam|chikki|laddu|barfi|jalebi|ice\s*cream)\b/i;

const ALLERGEN_TRIGGER_TERMS: Record<string, RegExp> = {
  shellfish: /\b(prawn|prawns|shrimp|crab|lobster|shellfish)\b/i,
  peanut: /\b(peanut|peanuts|groundnut)\b/i,
  tree_nut: /\b(cashew|almond|pistachio|walnut|nut|nuts)\b/i,
  dairy: /\b(paneer|cheese|butter|milk|cream|curd|lassi|rasmalai|gulab\s+jamun|ghee)\b/i,
  gluten: /\b(roti|naan|paratha|bhature|noodles|pasta|bread|brownie|wheat|maida)\b/i,
  soy: /\b(soy|soya|tofu|soybean)\b/i,
  egg: /\b(egg|eggs|omelette|bhurji)\b/i,
  sesame: /\b(sesame|til)\b/i,
};

export interface AllergenConflictResult {
  hasConflict: boolean;
  conflictingAllergens: string[];
  warningMessage: string | null;
}

export interface DishSafetyResult {
  safe: boolean;
  reasons: string[];
}

/**
 * Checks whether the user's explicit request mentions ingredients matching
 * their declared allergen exclusions.
 */
export function checkAllergenConflicts(
  query: string,
  excludedAllergens: string[] = []
): AllergenConflictResult {
  if (excludedAllergens.length === 0) {
    return {
      hasConflict: false,
      conflictingAllergens: [],
      warningMessage: null,
    };
  }

  const conflicts: string[] = [];
  for (const allergen of excludedAllergens) {
    const normalized = allergen.trim().toLowerCase();
    const pattern = ALLERGEN_TRIGGER_TERMS[normalized];
    if (pattern && pattern.test(query)) {
      conflicts.push(normalized);
    }
  }

  if (conflicts.length === 0) {
    return {
      hasConflict: false,
      conflictingAllergens: [],
      warningMessage: null,
    };
  }

  return {
    hasConflict: true,
    conflictingAllergens: conflicts,
    warningMessage: `Your profile excludes ${conflicts.join(", ")}. I will avoid dishes containing ${conflicts.join(", ")} and suggest safe alternatives instead.`,
  };
}

/**
 * Verifies a dish against an explicit dietary, allergen, and budget profile.
 */
export function verifyDishSafety(
  dish: Pick<
    MenuDish,
    "name" | "veg_type" | "jain_friendly" | "allergens" | "price"
  >,
  profile?: RecommendRequest["profile"]
): DishSafetyResult {
  if (!profile) {
    return { safe: true, reasons: [] };
  }

  const reasons: string[] = [];

  if (profile.diet === "jain") {
    if (!dish.jain_friendly || dish.veg_type !== "veg") {
      reasons.push(`"${dish.name}" is not Jain-friendly.`);
    }
  } else if (profile.diet === "veg" && dish.veg_type !== "veg") {
    reasons.push(`"${dish.name}" is ${dish.veg_type}, not vegetarian.`);
  } else if (profile.diet === "egg" && dish.veg_type === "nonveg") {
    reasons.push(`"${dish.name}" is non-vegetarian.`);
  }

  if (profile.allergens && profile.allergens.length > 0) {
    const excluded = new Set(
      profile.allergens.map((a) => a.trim().toLowerCase())
    );
    const matching = dish.allergens.filter((a) =>
      excluded.has(a.toLowerCase())
    );
    if (matching.length > 0) {
      reasons.push(
        `"${dish.name}" contains declared allergen(s): ${matching.join(", ")}.`
      );
    }
  }

  if (profile.maxBudget !== undefined && dish.price > profile.maxBudget) {
    reasons.push(
      `"${dish.name}" costs ₹${dish.price}, which exceeds your ₹${profile.maxBudget} budget.`
    );
  }

  return {
    safe: reasons.length === 0,
    reasons,
  };
}

/**
 * Detects explicit user approval to widen or relax previously set constraints.
 */
export function detectConstraintChangeApproval(
  message: string
): ConstraintChangeApproval {
  return {
    budgetApproved: BUDGET_RELAXATION_APPROVAL_REGEX.test(message),
    categoryApproved: CATEGORY_RELAXATION_APPROVAL_REGEX.test(message),
    cityApproved: CITY_RELAXATION_APPROVAL_REGEX.test(message),
    dietApproved: DIET_RELAXATION_APPROVAL_REGEX.test(message),
  };
}

function normalizeDietValue(value?: string | null): DietConstraint | null {
  if (
    value === "veg" ||
    value === "egg" ||
    value === "nonveg" ||
    value === "jain"
  ) {
    return value;
  }
  return null;
}

/**
 * Resolves authoritative hard constraints from explicit profile, current message,
 * and prior session state while never relaxing constraints without user approval.
 */
export function resolveTurnConstraints(params: {
  userMessage: string;
  explicitProfile?: RecommendRequest["profile"];
  session?: {
    dietPreference?: string | null;
    budgetPreference?: number | null;
    allergenPreferences?: string[];
    lastPreferences?: ExtractedPreferences | null;
  };
}): LockedTurnConstraints {
  const { userMessage, explicitProfile, session } = params;
  const parsed = parseNaturalLanguageRequest(userMessage, explicitProfile)
    .extractedPreferences;
  const approval = detectConstraintChangeApproval(userMessage);
  const prev = session?.lastPreferences ?? null;

  const hasExplicitBudgetInMsg =
    /\b(?:under|below|less\s+than|within|max(?:imum)?|up\s*to|upto|budget(?:\s+of)?|around)\s*(?:₹|rs\.?|inr)?\s*\d+\b|(?:₹|rs\.?|inr)\s*\d+\b/i.test(
      userMessage
    );
  const hasExplicitCityInMsg =
    /\b(bengaluru|bangalore|blr|mumbai|bombay|new\s+delhi|delhi|ncr|hyderabad|hyd|pune|chennai|madras)\b/i.test(
      userMessage
    );

  // Diet
  let diet: DietConstraint | null =
    explicitProfile?.diet ??
    (parsed.jainFriendly ? "jain" : normalizeDietValue(parsed.vegType));
  if (!diet && !approval.dietApproved) {
    diet =
      normalizeDietValue(session?.dietPreference) ??
      (prev?.jainFriendly ? "jain" : normalizeDietValue(prev?.vegType));
  }

  // City
  let city: string | null = hasExplicitCityInMsg
    ? parsed.city
    : (explicitProfile?.city ?? null);
  if (!city && !approval.cityApproved) {
    city = prev?.city ?? null;
  }

  // Budget
  const prevBudget = session?.budgetPreference ?? prev?.maxBudget ?? null;
  let maxBudget: number | null =
    explicitProfile?.maxBudget ??
    (hasExplicitBudgetInMsg ? parsed.maxBudget : null);
  if (maxBudget === null && !approval.budgetApproved) {
    maxBudget = prevBudget;
  } else if (
    explicitProfile?.maxBudget !== undefined &&
    hasExplicitBudgetInMsg &&
    parsed.maxBudget !== null
  ) {
    // Enforce the tighter or explicitly updated turn budget.
    maxBudget = parsed.maxBudget;
  }

  // Allergens: declared exclusions always carry forward as hard restrictions.
  const allergens = Array.from(
    new Set(
      [
        ...(session?.allergenPreferences ?? []),
        ...(prev?.excludedAllergens ?? []),
        ...(explicitProfile?.allergens ?? []),
        ...parsed.excludedAllergens,
      ]
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  // Category / Cuisines / Keywords
  const msgSpecifiesCategory =
    parsed.cuisines.length > 0 ||
    parsed.foodKeywords.length > 0 ||
    parsed.mealType !== null;
  let cuisines = parsed.cuisines;
  let mealType = parsed.mealType;
  let foodKeywords = parsed.foodKeywords;

  if (!msgSpecifiesCategory && !approval.categoryApproved && prev) {
    cuisines = prev.cuisines;
    mealType = prev.mealType;
    foodKeywords = prev.foodKeywords;
  }

  const conflict = checkAllergenConflicts(userMessage, allergens);

  return {
    city,
    diet,
    allergens,
    maxBudget,
    cuisines,
    mealType,
    foodKeywords,
    hasAllergenConflict: conflict.hasConflict,
  };
}

/**
 * Checks whether a recommended item satisfies the requested food category or cuisine.
 */
export function matchesRequestedCategory(
  item: Pick<RecommendationItem, "dish" | "restaurant">,
  constraints: Pick<
    LockedTurnConstraints,
    "cuisines" | "mealType" | "foodKeywords" | "hasAllergenConflict"
  >
): boolean {
  if (
    constraints.mealType === "dessert" ||
    constraints.cuisines.includes("Desserts")
  ) {
    return (
      item.restaurant.cuisine.toLowerCase() === "desserts" ||
      DESSERT_NAME_REGEX.test(item.dish.name)
    );
  }

  // When an allergen conflict triggered a safe-alternative request (e.g. "prawn curry"
  // while allergic to shellfish), cuisine/safe substitutes remain eligible as long as
  // allergens, diet, city, and budget constraints pass.
  if (constraints.hasAllergenConflict) {
    return true;
  }

  if (constraints.cuisines.length === 0 && constraints.foodKeywords.length === 0) {
    return true;
  }

  const cuisineMatched = constraints.cuisines.some(
    (c) => c.toLowerCase() === item.restaurant.cuisine.toLowerCase()
  );
  if (cuisineMatched) {
    return true;
  }

  const lowerDish = item.dish.name.toLowerCase();
  return constraints.foodKeywords.some((kw) =>
    lowerDish.includes(kw.toLowerCase())
  );
}

/**
 * Deterministically validates and filters candidate recommendations against all
 * locked user constraints before returning them to the model or user.
 */
export function filterAndValidateRecommendations(
  recommendations: RecommendationItem[],
  constraints: LockedTurnConstraints
): RecommendationItem[] {
  return recommendations
    .filter((item) => {
      if (!item.restaurant.is_open) {
        return false;
      }

      const safety = verifyDishSafety(item.dish, {
        diet: constraints.diet ?? undefined,
        allergens: constraints.allergens,
        maxBudget: constraints.maxBudget ?? undefined,
      });
      if (!safety.safe) {
        return false;
      }

      if (
        constraints.city &&
        item.restaurant.city.toLowerCase() !== constraints.city.toLowerCase()
      ) {
        return false;
      }

      return matchesRequestedCategory(item, constraints);
    })
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}

/**
 * Builds an honest, general user-facing message when zero dishes satisfy all
 * locked constraints, offering to adjust constraints only after user approval.
 */
export function buildNoResultsConstraintMessage(
  constraints: Pick<
    LockedTurnConstraints,
    "city" | "diet" | "allergens" | "maxBudget" | "cuisines" | "mealType"
  >
): string {
  const dietLabel =
    constraints.diet === "jain"
      ? "Jain "
      : constraints.diet === "veg"
        ? "vegetarian "
        : constraints.diet === "egg"
          ? "eggetarian "
          : constraints.diet === "nonveg"
            ? "non-vegetarian "
            : "";

  const categoryLabel =
    constraints.mealType === "dessert" ||
    constraints.cuisines.includes("Desserts")
      ? "desserts"
      : constraints.cuisines.length > 0
        ? `${constraints.cuisines.join("/")} dishes`
        : constraints.mealType
          ? `${constraints.mealType} dishes`
          : "dishes";

  const allergenPart =
    constraints.allergens.length > 0
      ? ` without ${constraints.allergens.join(", ")}`
      : "";
  const budgetPart =
    constraints.maxBudget !== null ? ` under ₹${constraints.maxBudget}` : "";
  const cityPart = constraints.city ? ` in ${constraints.city}` : "";

  const promptSuggestion =
    constraints.maxBudget !== null
      ? "Would you like to increase your budget or explore another category?"
      : "Would you like to explore another category or adjust your preferences?";

  return `I couldn't find any available ${dietLabel}${categoryLabel}${allergenPart}${budgetPart}${cityPart}. ${promptSuggestion}`.replace(
    /\s+/g,
    " "
  );
}
