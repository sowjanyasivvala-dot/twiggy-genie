import type { RecommendRequest } from "@/schemas/recommendation";
import type { MenuDish } from "@/types/commerce";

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
