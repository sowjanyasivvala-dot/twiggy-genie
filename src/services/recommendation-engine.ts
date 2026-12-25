import type { Prisma } from "@/generated/prisma/client";
import type { VegType } from "@/generated/prisma/enums";
import type { RecommendRequest } from "@/schemas/recommendation";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";
import type {
  ExtractedPreferences,
  MealType,
  RecommendationItem,
  RecommendResponse,
} from "@/types/recommendation";

export interface DishWithRestaurantRecord {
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
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open: boolean;
    price_band: number;
  };
}

export interface RecommendationPrismaClient {
  dish: {
    findMany: (args: {
      where?: Prisma.DishWhereInput;
      take?: number;
      orderBy?: Prisma.DishOrderByWithRelationInput[];
      select: {
        id: true;
        restaurant_id: true;
        name: true;
        veg_type: true;
        jain_friendly: true;
        spice_level: true;
        allergens: true;
        price: true;
        prep_minutes: true;
        rating: true;
        restaurant: {
          select: {
            id: true;
            name: true;
            city: true;
            cuisine: true;
            rating: true;
            open_hours: true;
            is_open: true;
            price_band: true;
          };
        };
      };
    }) => Promise<DishWithRestaurantRecord[]>;
  };
}

const BREAKFAST_DISH_PATTERNS = [
  "dosa",
  "idli",
  "medu vada",
  "upma",
  "paratha",
  "chole bhature",
  "lemon rice",
];

const SNACK_DISH_PATTERNS = [
  "puri",
  "pav",
  "dabeli",
  "chaat",
  "vada",
  "roll",
  "brownie",
];

const HEARTY_DINNER_CUISINES = new Set([
  "Biryani",
  "North Indian",
  "South Indian",
  "Chinese",
  "Healthy",
  "Seafood",
]);

function matchesMealSuitability(
  dish: DishWithRestaurantRecord,
  mealType: MealType
): { matches: boolean; hoursAligned: boolean } {
  const nameLower = dish.name.toLowerCase();
  const cuisine = dish.restaurant.cuisine;
  const openHours = dish.restaurant.open_hours;

  if (mealType === "breakfast") {
    const isBreakfastDish = BREAKFAST_DISH_PATTERNS.some((p) =>
      nameLower.includes(p)
    );
    const hoursAligned = openHours.startsWith("10:00");
    return { matches: isBreakfastDish, hoursAligned };
  }

  if (mealType === "dessert") {
    return { matches: cuisine === "Desserts", hoursAligned: true };
  }

  if (mealType === "snack") {
    const isSnack =
      cuisine === "Street Food" ||
      SNACK_DISH_PATTERNS.some((p) => nameLower.includes(p));
    return { matches: isSnack, hoursAligned: true };
  }

  if (mealType === "dinner") {
    const isDinnerCuisine = HEARTY_DINNER_CUISINES.has(cuisine);
    const hoursAligned =
      openHours === "18:00-02:00" || openHours === "10:00-23:00";
    return { matches: isDinnerCuisine, hoursAligned };
  }

  // lunch
  return {
    matches: HEARTY_DINNER_CUISINES.has(cuisine),
    hoursAligned: openHours.startsWith("10:00"),
  };
}

function buildWhereClause(
  prefs: ExtractedPreferences
): Prisma.DishWhereInput {
  const restaurantFilter: Prisma.RestaurantWhereInput = {
    is_open: true,
  };

  if (prefs.city) {
    restaurantFilter.city = prefs.city;
  }

  const andConditions: Prisma.DishWhereInput[] = [
    { restaurant: restaurantFilter },
  ];

  if (prefs.vegType) {
    andConditions.push({ veg_type: prefs.vegType });
  }

  if (prefs.jainFriendly === true) {
    andConditions.push({ jain_friendly: true });
  }

  if (prefs.excludedAllergens.length > 0) {
    andConditions.push({
      NOT: {
        allergens: {
          hasSome: prefs.excludedAllergens,
        },
      },
    });
  }

  if (prefs.maxBudget !== null) {
    andConditions.push({
      price: {
        lte: prefs.maxBudget,
      },
    });
  }

  const relevanceOr: Prisma.DishWhereInput[] = [];
  if (prefs.cuisines.length > 0) {
    relevanceOr.push({
      restaurant: {
        cuisine: {
          in: prefs.cuisines,
        },
      },
    });
  }
  for (const keyword of prefs.foodKeywords) {
    relevanceOr.push({
      name: {
        contains: keyword,
        mode: "insensitive",
      },
    });
  }

  if (relevanceOr.length > 0) {
    andConditions.push({ OR: relevanceOr });
  } else if (prefs.mealType === "breakfast") {
    andConditions.push({
      OR: BREAKFAST_DISH_PATTERNS.map((pattern) => ({
        name: {
          contains: pattern,
          mode: "insensitive",
        },
      })),
    });
  }

  return { AND: andConditions };
}

function scoreDish(
  dish: DishWithRestaurantRecord,
  prefs: ExtractedPreferences
): {
  matchScore: number;
  reason: string;
  matchedFactors: string[];
  estimatedTotalForParty: number | null;
} {
  let score = 0;
  let maxPossible = 0;
  const matchedFactors: string[] = [];
  const reasons: string[] = [];
  const nameLower = dish.name.toLowerCase();

  // 1. Food keyword / intent relevance (up to 30 pts)
  if (prefs.foodKeywords.length > 0) {
    maxPossible += 30;
    const matchedKeywords = prefs.foodKeywords.filter((k) =>
      nameLower.includes(k.toLowerCase())
    );
    if (matchedKeywords.length > 0) {
      const ratio = Math.min(1, matchedKeywords.length / prefs.foodKeywords.length);
      score += 18 + Math.round(ratio * 12);
      matchedFactors.push(`Matches "${matchedKeywords.join(", ")}"`);
      reasons.push(`matches your request for ${matchedKeywords.join(", ")}`);
    }
  } else {
    maxPossible += 10;
    score += 10;
  }

  // 2. Cuisine match (up to 15 pts)
  if (prefs.cuisines.length > 0) {
    maxPossible += 15;
    if (prefs.cuisines.includes(dish.restaurant.cuisine)) {
      score += 15;
      matchedFactors.push(`${dish.restaurant.cuisine} cuisine`);
      reasons.push(`${dish.restaurant.cuisine} specialty`);
    }
  }

  // 3. Dietary & allergen match (up to 15 pts)
  if (prefs.vegType || prefs.jainFriendly || prefs.excludedAllergens.length > 0) {
    maxPossible += 15;
    let dietScore = 0;
    if (prefs.jainFriendly && dish.jain_friendly) {
      dietScore += 8;
      matchedFactors.push("Jain-friendly");
      reasons.push("Jain-friendly");
    } else if (prefs.vegType && dish.veg_type === prefs.vegType) {
      dietScore += 8;
      const label =
        dish.veg_type === "veg"
          ? "Vegetarian"
          : dish.veg_type === "egg"
            ? "Eggetarian"
            : "Non-veg";
      matchedFactors.push(label);
      reasons.push(label.toLowerCase());
    }
    if (prefs.excludedAllergens.length > 0) {
      const hasAllergen = prefs.excludedAllergens.some((a) =>
        dish.allergens.includes(a)
      );
      if (!hasAllergen) {
        dietScore += 7;
        matchedFactors.push(`No ${prefs.excludedAllergens.join("/")}`);
      }
    } else if (dietScore > 0) {
      dietScore += 7;
    }
    score += Math.min(15, dietScore);
  }

  // 4. Budget compatibility (up to 15 pts)
  if (prefs.maxBudget !== null) {
    maxPossible += 15;
    const effectiveTotal =
      prefs.partySize && prefs.partySize > 1
        ? dish.price * prefs.partySize
        : dish.price;
    if (effectiveTotal <= prefs.maxBudget) {
      score += 15;
      matchedFactors.push(`Under ₹${prefs.maxBudget}`);
      reasons.push(`priced at ₹${dish.price} (within ₹${prefs.maxBudget})`);
    } else if (dish.price <= prefs.maxBudget) {
      score += 10;
      matchedFactors.push(`₹${dish.price}/dish`);
      reasons.push(`₹${dish.price} per dish (under ₹${prefs.maxBudget})`);
    }
  } else if (prefs.budgetTier === "affordable") {
    maxPossible += 15;
    if (dish.price <= 200 && dish.restaurant.price_band <= 2) {
      score += 15;
      matchedFactors.push("Budget-friendly");
      reasons.push(`affordable at ₹${dish.price}`);
    } else if (dish.price <= 260) {
      score += 10;
      matchedFactors.push("Good value");
      reasons.push(`good value at ₹${dish.price}`);
    } else {
      score += 3;
    }
  }

  // 5. Spice preference (up to 10 pts)
  if (prefs.spicePreference) {
    maxPossible += 10;
    if (prefs.spicePreference === "very_spicy") {
      score += dish.spice_level >= 4 ? 10 : dish.spice_level === 3 ? 5 : 0;
      if (dish.spice_level >= 4) {
        matchedFactors.push(`Spice ${dish.spice_level}/5`);
        reasons.push(`extra spicy (${dish.spice_level}/5)`);
      }
    } else if (prefs.spicePreference === "spicy") {
      score += dish.spice_level >= 3 ? 10 : dish.spice_level === 2 ? 4 : 0;
      if (dish.spice_level >= 3) {
        matchedFactors.push(`Spice ${dish.spice_level}/5`);
        reasons.push(`spicy (${dish.spice_level}/5)`);
      }
    } else if (prefs.spicePreference === "medium") {
      score += dish.spice_level >= 2 && dish.spice_level <= 3 ? 10 : 4;
      if (dish.spice_level >= 2 && dish.spice_level <= 3) {
        matchedFactors.push(`Medium spice (${dish.spice_level}/5)`);
      }
    } else if (prefs.spicePreference === "mild") {
      score += dish.spice_level <= 1 ? 10 : dish.spice_level === 2 ? 5 : 0;
      if (dish.spice_level <= 1) {
        matchedFactors.push(`Mild (${dish.spice_level}/5)`);
        reasons.push(`mild spice (${dish.spice_level}/5)`);
      }
    }
  }

  // 6. Meal suitability & party size (up to 10 pts)
  if (prefs.mealType) {
    maxPossible += 10;
    const mealFit = matchesMealSuitability(dish, prefs.mealType);
    if (mealFit.matches && mealFit.hoursAligned) {
      score += 10;
      matchedFactors.push(`Ideal for ${prefs.mealType}`);
      reasons.push(`great for ${prefs.mealType}`);
    } else if (mealFit.matches) {
      score += 6;
      matchedFactors.push(`Suited for ${prefs.mealType}`);
    }
  }

  if (prefs.partySize && prefs.partySize >= 2) {
    maxPossible += 6;
    if (/\((Combo|Large|Special)\)/i.test(dish.name)) {
      score += 6;
      matchedFactors.push(`Shareable for ${prefs.partySize}`);
    } else {
      score += 3;
    }
  }

  // 7. City + Rating + Prep speed (up to 14 pts)
  if (prefs.city) {
    maxPossible += 6;
    if (dish.restaurant.city.toLowerCase() === prefs.city.toLowerCase()) {
      score += 6;
      matchedFactors.push(dish.restaurant.city);
    }
  }

  maxPossible += 10;
  const avgRating = (dish.rating + dish.restaurant.rating) / 2;
  const ratingScore = Math.max(0, Math.min(8, ((avgRating - 3.0) / 2.0) * 8));
  score += ratingScore;

  if (prefs.maxPrepMinutes !== null) {
    maxPossible += 6;
    if (dish.prep_minutes <= prefs.maxPrepMinutes) {
      score += 6;
      matchedFactors.push(`${dish.prep_minutes} min prep`);
    }
  } else if (dish.prep_minutes <= 15) {
    score += 2;
    matchedFactors.push(`Fast ${dish.prep_minutes} min prep`);
  }

  const normalizedScore =
    maxPossible > 0
      ? Math.max(1, Math.min(100, Math.round((score / maxPossible) * 100)))
      : 50;

  const estimatedTotalForParty =
    prefs.partySize && prefs.partySize >= 2
      ? dish.price * prefs.partySize
      : null;

  const reasonParts = reasons.slice(0, 3);
  const locationText = `from ${dish.restaurant.name} in ${dish.restaurant.city}`;
  const ratingText = `rated ${dish.rating.toFixed(1)}★ (${dish.prep_minutes} min prep)`;
  const partyText = estimatedTotalForParty
    ? `; est. ₹${estimatedTotalForParty} for ${prefs.partySize}`
    : "";

  const reason =
    reasonParts.length > 0
      ? `${reasonParts[0].charAt(0).toUpperCase() + reasonParts[0].slice(1)}${reasonParts.length > 1 ? `, ${reasonParts.slice(1).join(", ")}` : ""} ${locationText}, ${ratingText}${partyText}.`
      : `Top-rated ${dish.restaurant.cuisine} pick ${locationText} at ₹${dish.price}, ${ratingText}${partyText}.`;

  return {
    matchScore: normalizedScore,
    reason,
    matchedFactors,
    estimatedTotalForParty,
  };
}

/**
 * Queries real restaurant and dish records via Prisma, scores them against
 * extracted preferences, and returns paginated recommendations with explanations.
 */
export async function recommendFood(
  prisma: RecommendationPrismaClient,
  request: RecommendRequest
): Promise<RecommendResponse> {
  const { parsedIntent, extractedPreferences } = parseNaturalLanguageRequest(
    request.query,
    request.profile
  );

  const where = buildWhereClause(extractedPreferences);

  const candidates = await prisma.dish.findMany({
    where,
    take: 240,
    orderBy: [{ rating: "desc" }, { restaurant: { rating: "desc" } }, { price: "asc" }],
    select: {
      id: true,
      restaurant_id: true,
      name: true,
      veg_type: true,
      jain_friendly: true,
      spice_level: true,
      allergens: true,
      price: true,
      prep_minutes: true,
      rating: true,
      restaurant: {
        select: {
          id: true,
          name: true,
          city: true,
          cuisine: true,
          rating: true,
          open_hours: true,
          is_open: true,
          price_band: true,
        },
      },
    },
  });

  const scored = candidates
    .map((dish) => {
      const evaluation = scoreDish(dish, extractedPreferences);
      return {
        dish,
        ...evaluation,
      };
    })
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      if (b.dish.rating !== a.dish.rating) {
        return b.dish.rating - a.dish.rating;
      }
      if (b.dish.restaurant.rating !== a.dish.restaurant.rating) {
        return b.dish.restaurant.rating - a.dish.restaurant.rating;
      }
      if (a.dish.price !== b.dish.price) {
        return a.dish.price - b.dish.price;
      }
      return a.dish.id.localeCompare(b.dish.id);
    });

  const total = scored.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / request.limit);
  const start = (request.page - 1) * request.limit;
  const pageSlice = scored.slice(start, start + request.limit);

  const recommendations: RecommendationItem[] = pageSlice.map((entry, idx) => ({
    rank: start + idx + 1,
    matchScore: entry.matchScore,
    reason: entry.reason,
    matchedFactors: entry.matchedFactors,
    estimatedTotalForParty: entry.estimatedTotalForParty,
    restaurant: entry.dish.restaurant,
    dish: {
      id: entry.dish.id,
      restaurant_id: entry.dish.restaurant_id,
      name: entry.dish.name,
      veg_type: entry.dish.veg_type,
      jain_friendly: entry.dish.jain_friendly,
      spice_level: entry.dish.spice_level,
      allergens: entry.dish.allergens,
      price: entry.dish.price,
      prep_minutes: entry.dish.prep_minutes,
      rating: entry.dish.rating,
    },
  }));

  const status: RecommendResponse["status"] =
    total === 0
      ? "no_results"
      : parsedIntent.isAmbiguous
        ? "ambiguous"
        : "ok";

  const noResultsGuidance =
    total === 0
      ? await buildNoResultsGuidance(prisma, extractedPreferences)
      : undefined;

  return {
    status,
    query: request.query,
    parsedIntent,
    extractedPreferences,
    recommendations,
    pagination: {
      page: request.page,
      limit: request.limit,
      total,
      totalPages,
    },
    ...(noResultsGuidance ? { noResultsGuidance } : {}),
  };
}

function toNoResultsAlternative(dish: DishWithRestaurantRecord) {
  return {
    dishId: dish.id,
    dishName: dish.name,
    restaurantId: dish.restaurant.id,
    restaurantName: dish.restaurant.name,
    city: dish.restaurant.city,
    cuisine: dish.restaurant.cuisine,
    price: dish.price,
  };
}

/**
 * Queries strictly safe (diet + allergen compliant, open restaurant) fallback
 * options from the database when exact recommendation filters yield 0 matches.
 * Never fabricates dishes, restaurants, or prices.
 */
async function buildNoResultsGuidance(
  prisma: RecommendationPrismaClient,
  prefs: ExtractedPreferences
) {
  const safeBase = {
    vegType: prefs.vegType ?? undefined,
    jainFriendly: prefs.jainFriendly === true ? true : undefined,
    excludeAllergens:
      prefs.excludedAllergens.length > 0 ? prefs.excludedAllergens : undefined,
    isOpenOnly: true,
    sortBy: "price" as const,
  };

  const inCityAlternatives = prefs.city
    ? await searchCatalogDishes(prisma, {
        ...safeBase,
        city: prefs.city,
        limit: 3,
      })
    : [];

  const crossCityCategoryAlternatives =
    prefs.cuisines.length > 0 || prefs.mealType === "dessert"
      ? await searchCatalogDishes(prisma, {
          ...safeBase,
          cuisine: prefs.cuisines[0],
          category: prefs.mealType === "dessert" ? "dessert" : undefined,
          maxPrice: prefs.maxBudget ?? undefined,
          limit: 3,
        })
      : [];

  const seen = new Set<string>();
  const alternatives = [
    ...inCityAlternatives,
    ...crossCityCategoryAlternatives,
  ]
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, 4)
    .map(toNoResultsAlternative);

  const constraintParts: string[] = [];
  if (prefs.city) constraintParts.push(`in ${prefs.city}`);
  if (prefs.cuisines.length > 0) {
    constraintParts.push(prefs.cuisines.join("/"));
  } else if (prefs.mealType) {
    constraintParts.push(prefs.mealType);
  }
  if (prefs.maxBudget !== null) constraintParts.push(`under ₹${prefs.maxBudget}`);

  const constraintSummary =
    constraintParts.length > 0 ? ` (${constraintParts.join(", ")})` : "";

  const hints: string[] = [];
  if (inCityAlternatives.length > 0 && prefs.city) {
    const cheapestInCity = inCityAlternatives[0];
    hints.push(
      `The lowest-priced matching open options in ${prefs.city} start at ₹${cheapestInCity.price} (for example, ${cheapestInCity.name} at ${cheapestInCity.restaurant.name})`
    );
  }
  const otherCityOption = crossCityCategoryAlternatives.find(
    (d) =>
      !prefs.city || d.restaurant.city.toLowerCase() !== prefs.city.toLowerCase()
  );
  if (otherCityOption) {
    hints.push(
      `within-budget ${otherCityOption.restaurant.cuisine} options are available in ${otherCityOption.restaurant.city} (such as ${otherCityOption.name} at ${otherCityOption.restaurant.name} for ₹${otherCityOption.price})`
    );
  }

  const baseNotice = `No open-restaurant dishes matched every constraint${constraintSummary}.`;
  const guidanceTail =
    hints.length > 0
      ? ` ${hints.join("; ")}.`
      : " Try increasing your budget or relaxing your city or cuisine filters and I will search again.";

  return {
    message: `${baseNotice}${guidanceTail}`,
    alternatives,
  };
}

export interface SearchCatalogDishesInput {
  query?: string;
  cuisine?: string;
  category?: MealType;
  vegType?: VegType;
  jainFriendly?: boolean;
  maxPrice?: number;
  minRating?: number;
  excludeAllergens?: string[];
  city?: string;
  isOpenOnly?: boolean;
  sortBy?: "rating" | "price" | "price_asc" | "price_desc" | "prep_minutes";
  limit?: number;
}

function resolveCatalogDishOrderBy(
  sortBy?: SearchCatalogDishesInput["sortBy"]
): Prisma.DishOrderByWithRelationInput[] {
  if (sortBy === "price" || sortBy === "price_asc") {
    return [{ price: "asc" }, { rating: "desc" }];
  }
  if (sortBy === "price_desc") {
    return [{ price: "desc" }, { rating: "desc" }];
  }
  if (sortBy === "prep_minutes") {
    return [{ prep_minutes: "asc" }, { rating: "desc" }];
  }
  return [{ rating: "desc" }, { price: "asc" }];
}

/**
 * Searches catalog dishes using structured filters while reusing meal-category
 * suitability logic and Prisma DishWithRestaurantRecord projections.
 */
export async function searchCatalogDishes(
  prisma: RecommendationPrismaClient,
  input: SearchCatalogDishesInput
): Promise<DishWithRestaurantRecord[]> {
  const andConditions: Prisma.DishWhereInput[] = [];
  const restaurantWhere: Prisma.RestaurantWhereInput = {};

  if (input.isOpenOnly !== false) {
    restaurantWhere.is_open = true;
  }
  if (input.city) {
    restaurantWhere.city = { equals: input.city, mode: "insensitive" };
  }
  if (input.cuisine) {
    restaurantWhere.cuisine = { equals: input.cuisine, mode: "insensitive" };
  }
  if (Object.keys(restaurantWhere).length > 0) {
    andConditions.push({ restaurant: restaurantWhere });
  }

  if (input.vegType) {
    andConditions.push({ veg_type: input.vegType });
  }
  if (input.jainFriendly === true) {
    andConditions.push({ jain_friendly: true });
  }
  if (input.maxPrice !== undefined) {
    andConditions.push({ price: { lte: input.maxPrice } });
  }
  if (input.minRating !== undefined) {
    andConditions.push({ rating: { gte: input.minRating } });
  }
  if (input.excludeAllergens && input.excludeAllergens.length > 0) {
    andConditions.push({
      NOT: {
        allergens: {
          hasSome: input.excludeAllergens.map((a) => a.trim().toLowerCase()),
        },
      },
    });
  }
  if (input.query) {
    andConditions.push({
      OR: [
        { name: { contains: input.query, mode: "insensitive" } },
        {
          restaurant: {
            name: { contains: input.query, mode: "insensitive" },
          },
        },
        {
          restaurant: {
            cuisine: { contains: input.query, mode: "insensitive" },
          },
        },
      ],
    });
  }

  const where: Prisma.DishWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  const candidates = await prisma.dish.findMany({
    where,
    take: input.limit ? Math.max(150, input.limit * 4) : 150,
    orderBy: resolveCatalogDishOrderBy(input.sortBy),
    select: {
      id: true,
      restaurant_id: true,
      name: true,
      veg_type: true,
      jain_friendly: true,
      spice_level: true,
      allergens: true,
      price: true,
      prep_minutes: true,
      rating: true,
      restaurant: {
        select: {
          id: true,
          name: true,
          city: true,
          cuisine: true,
          rating: true,
          open_hours: true,
          is_open: true,
          price_band: true,
        },
      },
    },
  });

  const filtered = input.category
    ? candidates.filter(
        (dish) => matchesMealSuitability(dish, input.category!).matches
      )
    : candidates;

  return filtered.slice(0, input.limit ?? 10);
}

export async function searchDishesPaginated(
  prisma: RecommendationPrismaClient,
  input: SearchCatalogDishesInput & { page?: number; limit?: number }
) {
  const page = input.page ?? 1;
  const limit = input.limit ?? 20;
  const matched = await searchCatalogDishes(prisma, {
    ...input,
    limit: Math.max(200, page * limit + 20),
  });
  const total = matched.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const start = (page - 1) * limit;
  return {
    dishes: matched.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}
