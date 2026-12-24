import { isUnsafeAgentRequest } from "@/agents/system-prompt";
import type { RecommendRequest } from "@/schemas/recommendation";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";

export type RequestScopeCategory =
  | "food_domain"
  | "greeting_or_followup"
  | "out_of_scope"
  | "security_violation";

export interface RequestScopeClassification {
  allowed: boolean;
  category: RequestScopeCategory;
  detectedIntent: string;
  refusalMessage: string | null;
}

export interface AmbiguityAssessment {
  isAmbiguous: boolean;
  clarifyingQuestion: string | null;
}

const FOOD_OR_COMMERCE_CORE_REGEX =
  /\b(food|eat|hungry|craving|meal|breakfast|lunch|dinner|snack|dessert|sweet|restaurant|restaurants|cafe|kitchen|menu|dish|dishes|cuisine|veg|vegetarian|non[\s-]?veg|egg|jain|vegan|spicy|mild|biryani|dosa|idli|vada|upma|paneer|chicken|mutton|prawn|fish|noodles|chaat|curry|paratha|thali|cart|basket|bag|order|checkout|total|price|budget|rupees|inr|rs\.?|add|remove|delete|update|quantity|qty|status|track|eta|delivery|allergy|allergen|peanut|dairy|gluten|shellfish|soy|nut|recommend|suggest)\b|[₹]|R\d{3}|D\d{4}|ORD-\d+/i;

const CITY_OR_DISCOVERY_REGEX =
  /\b(bengaluru|bangalore|mumbai|delhi|hyderabad|chennai|pune|under|below|find|show|get|something|anything|surprise\s+me|what\s+should)\b/i;

const GREETING_OR_FOLLOWUP_REGEX =
  /^(hi|hello|hey|good\s+(morning|afternoon|evening)|help|start|thanks|thank\s+you|yes|yeah|yep|no|nope|confirm|confirmed|cancel|ok|okay|sure|proceed|go\s+ahead|first|second|third|cheaper|more|next|make\s+it\s+(?:one|two|three|four|five|\d+))[.!?\s]*$/i;

const EXPLICIT_OUT_OF_SCOPE_REGEX =
  /\b(weather|forecast|temperature|stock\s*market|share\s*price|crypto|bitcoin|ethereum|python|javascript|typescript|write\s+(?:a\s+)?code|solve\s+equation|math|calculus|algebra|physics|chemistry|flight|hotel|train\s+ticket|movie\s+ticket|politics|election|president|prime\s+minister|medical\s+advice|diagnose|lawsuit|legal\s+advice|poem|essay|translate)\b/i;

/**
 * Classifies whether a user message is within Twiggy Genie's food-ordering
 * domain or should be refused as out-of-scope or a security violation.
 */
export function classifyRequestScope(
  message: string,
  sessionHasContext = false
): RequestScopeClassification {
  const trimmed = message.trim();

  if (isUnsafeAgentRequest(trimmed)) {
    return {
      allowed: false,
      category: "security_violation",
      detectedIntent: "safety_refusal",
      refusalMessage:
        "I can only help with discovering restaurants, browsing menus, managing your cart, and placing or tracking food orders in your current session.",
    };
  }

  const hasCoreFoodSignal = FOOD_OR_COMMERCE_CORE_REGEX.test(trimmed);

  if (EXPLICIT_OUT_OF_SCOPE_REGEX.test(trimmed) && !hasCoreFoodSignal) {
    return {
      allowed: false,
      category: "out_of_scope",
      detectedIntent: "out_of_scope",
      refusalMessage:
        "I am Twiggy Genie, your food ordering assistant. I can help you find restaurants, explore menus, check prices, manage your cart, and place or track food orders—I cannot help with non-food topics.",
    };
  }

  if (hasCoreFoodSignal || CITY_OR_DISCOVERY_REGEX.test(trimmed)) {
    return {
      allowed: true,
      category: "food_domain",
      detectedIntent: "food_commerce",
      refusalMessage: null,
    };
  }

  if (GREETING_OR_FOLLOWUP_REGEX.test(trimmed) || sessionHasContext) {
    return {
      allowed: true,
      category: "greeting_or_followup",
      detectedIntent: "conversational_followup",
      refusalMessage: null,
    };
  }

  return {
    allowed: false,
    category: "out_of_scope",
    detectedIntent: "out_of_scope",
    refusalMessage:
      "I can help with restaurant search, dish recommendations, dietary filters, cart updates, and food orders. Try asking something like \"Suggest spicy vegetarian food in Hyderabad\" or \"Show me biryani under ₹250\".",
  };
}

const COMMERCE_OR_FOLLOWUP_ACTION_REGEX =
  /\b(cart|basket|order|checkout|status|track|menu|restaurant|restaurants|add|remove|delete|update|quantity|confirm|yes|no|cancel|first|second|third|total)\b|R\d{3}|D\d{4}|ORD-\d+/i;

const UNDERSPECIFIED_COLD_PHRASE_REGEX =
  /^(make\s+it\s+(?:one|two|three|four|five|\d+)|something\s+nice|food|what\s+should\s+i\s+eat)[.!?\s]*$/i;

/**
 * Checks whether a food discovery query is too vague to execute meaningfully
 * and should prompt the user with a clarifying question first.
 */
export function detectAmbiguousFoodRequest(
  message: string,
  sessionHasContext = false,
  profile?: RecommendRequest["profile"]
): AmbiguityAssessment {
  const trimmed = message.trim();

  if (!sessionHasContext && UNDERSPECIFIED_COLD_PHRASE_REGEX.test(trimmed)) {
    return {
      isAmbiguous: true,
      clarifyingQuestion:
        "Could you share which dish, cuisine, city, dietary preference, or budget you would like to order with first?",
    };
  }

  if (
    sessionHasContext ||
    COMMERCE_OR_FOLLOWUP_ACTION_REGEX.test(trimmed) ||
    GREETING_OR_FOLLOWUP_REGEX.test(trimmed)
  ) {
    return { isAmbiguous: false, clarifyingQuestion: null };
  }

  const { parsedIntent } = parseNaturalLanguageRequest(trimmed, profile);
  if (parsedIntent.isAmbiguous) {
    return {
      isAmbiguous: true,
      clarifyingQuestion:
        parsedIntent.clarifyingQuestion ??
        "Could you share what cuisine, dietary preference (veg/non-veg/Jain), budget, or city you would like?",
    };
  }

  return { isAmbiguous: false, clarifyingQuestion: null };
}
