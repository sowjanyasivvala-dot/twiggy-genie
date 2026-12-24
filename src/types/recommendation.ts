import type { VegType } from "@/generated/prisma/enums";

export type SpicePreference = "mild" | "medium" | "spicy" | "very_spicy";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack" | "dessert";

export type BudgetTier = "affordable" | "moderate" | "premium";

export interface ExtractedPreferences {
  foodKeywords: string[];
  cuisines: string[];
  vegType: VegType | null;
  jainFriendly: boolean | null;
  excludedAllergens: string[];
  maxBudget: number | null;
  budgetTier: BudgetTier | null;
  spicePreference: SpicePreference | null;
  mealType: MealType | null;
  city: string | null;
  dietaryTags: string[];
  partySize: number | null;
  maxPrepMinutes: number | null;
}

export interface ParsedIntent {
  label: string;
  confidence: number;
  matchedCatalogIntentIds: number[];
  isAmbiguous: boolean;
  clarifyingQuestion: string | null;
}

export interface RecommendedRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface RecommendedDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface RecommendationItem {
  rank: number;
  matchScore: number;
  reason: string;
  matchedFactors: string[];
  estimatedTotalForParty: number | null;
  restaurant: RecommendedRestaurant;
  dish: RecommendedDish;
}

export interface RecommendationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NoResultsAlternative {
  dishId: string;
  dishName: string;
  restaurantId: string;
  restaurantName: string;
  city: string;
  cuisine: string;
  price: number;
}

export interface NoResultsGuidance {
  message: string;
  alternatives: NoResultsAlternative[];
}

export interface RecommendResponse {
  status: "ok" | "ambiguous" | "no_results";
  query: string;
  parsedIntent: ParsedIntent;
  extractedPreferences: ExtractedPreferences;
  recommendations: RecommendationItem[];
  pagination: RecommendationPagination;
  noResultsGuidance?: NoResultsGuidance;
}
