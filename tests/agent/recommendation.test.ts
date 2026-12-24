import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { RecommendRequestSchema } from "@/schemas/recommendation";
import { parseNaturalLanguageRequest } from "@/services/intent-parser";
import { handleRecommendRequest } from "@/services/recommend-handler";
import {
  recommendFood,
  type DishWithRestaurantRecord,
  type RecommendationPrismaClient,
} from "@/services/recommendation-engine";

const SAMPLE_RECORDS: DishWithRestaurantRecord[] = [
  {
    id: "D0001",
    restaurant_id: "R001",
    name: "Mysore Masala Dosa",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 4,
    allergens: [],
    price: 135,
    prep_minutes: 10,
    rating: 4.7,
    restaurant: {
      id: "R001",
      name: "Chaat Hub 1",
      city: "Bengaluru",
      cuisine: "South Indian",
      rating: 4.7,
      open_hours: "10:00-23:00",
      is_open: true,
      price_band: 2,
    },
  },
  {
    id: "D0003",
    restaurant_id: "R001",
    name: "Rava Upma",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 1,
    allergens: ["gluten", "tree_nut"],
    price: 120,
    prep_minutes: 10,
    rating: 4.5,
    restaurant: {
      id: "R001",
      name: "Chaat Hub 1",
      city: "Bengaluru",
      cuisine: "South Indian",
      rating: 4.7,
      open_hours: "10:00-23:00",
      is_open: true,
      price_band: 2,
    },
  },
  {
    id: "D0101",
    restaurant_id: "R010",
    name: "Paneer Biryani (Combo)",
    veg_type: "veg",
    jain_friendly: false,
    spice_level: 3,
    allergens: ["dairy"],
    price: 220,
    prep_minutes: 18,
    rating: 4.6,
    restaurant: {
      id: "R010",
      name: "Nizam Kitchen 10",
      city: "Hyderabad",
      cuisine: "Biryani",
      rating: 4.4,
      open_hours: "10:00-23:00",
      is_open: true,
      price_band: 2,
    },
  },
  {
    id: "D0201",
    restaurant_id: "R020",
    name: "Gulab Jamun",
    veg_type: "veg",
    jain_friendly: true,
    spice_level: 0,
    allergens: ["dairy", "gluten"],
    price: 110,
    prep_minutes: 10,
    rating: 4.8,
    restaurant: {
      id: "R020",
      name: "Mithai Box 20",
      city: "Mumbai",
      cuisine: "Desserts",
      rating: 4.6,
      open_hours: "10:00-23:00",
      is_open: true,
      price_band: 1,
    },
  },
];

function createMockPrisma(
  records: DishWithRestaurantRecord[]
) {
  const findManySpy = vi.fn<RecommendationPrismaClient["dish"]["findMany"]>(
    async () => records
  );
  const client: RecommendationPrismaClient = {
    dish: {
      findMany: findManySpy,
    },
  };
  return {
    client,
    findManySpy,
  };
}

describe("Natural-language intent parser", () => {
  it("recognizes spicy vegetarian food", () => {
    const { extractedPreferences, parsedIntent } = parseNaturalLanguageRequest(
      "I want spicy vegetarian food."
    );

    expect(extractedPreferences.vegType).toBe("veg");
    expect(extractedPreferences.spicePreference).toBe("spicy");
    expect(parsedIntent.isAmbiguous).toBe(false);
  });

  it("recognizes affordable breakfast in Bengaluru", () => {
    const { extractedPreferences } = parseNaturalLanguageRequest(
      "Suggest affordable breakfast in Bengaluru."
    );

    expect(extractedPreferences.city).toBe("Bengaluru");
    expect(extractedPreferences.mealType).toBe("breakfast");
    expect(extractedPreferences.budgetTier).toBe("affordable");
  });

  it("recognizes biryani under ₹250", () => {
    const { extractedPreferences } = parseNaturalLanguageRequest(
      "Find the best biryani under ₹250."
    );

    expect(extractedPreferences.cuisines).toContain("Biryani");
    expect(extractedPreferences.foodKeywords).toContain("Biryani");
    expect(extractedPreferences.maxBudget).toBe(250);
  });

  it("recognizes dessert / sweet intent", () => {
    const { extractedPreferences, parsedIntent } = parseNaturalLanguageRequest(
      "I want something sweet."
    );

    expect(extractedPreferences.mealType).toBe("dessert");
    expect(extractedPreferences.cuisines).toContain("Desserts");
    expect(parsedIntent.label).toBe("find_desserts");
  });

  it("recognizes healthy dinner options", () => {
    const { extractedPreferences } = parseNaturalLanguageRequest(
      "Recommend healthy dinner options."
    );

    expect(extractedPreferences.cuisines).toContain("Healthy");
    expect(extractedPreferences.mealType).toBe("dinner");
    expect(extractedPreferences.dietaryTags).toContain("healthy");
  });

  it("recognizes cuisine and party size for two people", () => {
    const { extractedPreferences } = parseNaturalLanguageRequest(
      "Suggest South Indian food for two people."
    );

    expect(extractedPreferences.cuisines).toContain("South Indian");
    expect(extractedPreferences.partySize).toBe(2);
  });

  it("extracts Jain diet and allergen exclusions", () => {
    const { extractedPreferences } = parseNaturalLanguageRequest(
      "jain food, gluten free, no peanuts"
    );

    expect(extractedPreferences.vegType).toBe("veg");
    expect(extractedPreferences.jainFriendly).toBe(true);
    expect(extractedPreferences.excludedAllergens).toEqual(
      expect.arrayContaining(["gluten", "peanut"])
    );
  });

  it("flags ambiguous requests with a clarifying question", () => {
    const { parsedIntent } = parseNaturalLanguageRequest("something nice");

    expect(parsedIntent.isAmbiguous).toBe(true);
    expect(parsedIntent.clarifyingQuestion).toBeTruthy();
  });
});

describe("Recommendation engine filtering and ranking", () => {
  it("applies vegetarian, budget, city, and breakfast filters to Prisma query", async () => {
    const { client, findManySpy } = createMockPrisma(
      SAMPLE_RECORDS.filter(
        (d) => d.restaurant.city === "Bengaluru" && d.price <= 150
      )
    );

    const response = await recommendFood(client, {
      query: "Suggest spicy vegetarian breakfast under 150 in Bengaluru",
      page: 1,
      limit: 8,
    });

    expect(findManySpy).toHaveBeenCalledTimes(1);
    const callArg = findManySpy.mock.calls[0][0] as Prisma.DishFindManyArgs;
    const andFilters = (callArg.where as { AND: unknown[] }).AND;

    expect(andFilters).toEqual(
      expect.arrayContaining([
        { restaurant: { is_open: true, city: "Bengaluru" } },
        { veg_type: "veg" },
        { price: { lte: 150 } },
      ])
    );

    // Mysore Masala Dosa (spice 4) should rank above Rava Upma (spice 1) for "spicy"
    expect(response.status).toBe("ok");
    expect(response.recommendations[0].dish.id).toBe("D0001");
    expect(response.recommendations[0].matchScore).toBeGreaterThan(
      response.recommendations[1].matchScore
    );
    expect(response.recommendations[0].reason).toContain("Chaat Hub 1");
  });

  it("applies cuisine filter for biryani queries", async () => {
    const { client, findManySpy } = createMockPrisma([SAMPLE_RECORDS[2]]);

    const response = await recommendFood(client, {
      query: "Find the best biryani under ₹250.",
      page: 1,
      limit: 8,
    });

    const callArg = findManySpy.mock.calls[0][0] as Prisma.DishFindManyArgs;
    const serializedWhere = JSON.stringify(callArg.where);
    expect(serializedWhere).toContain('"Biryani"');
    expect(serializedWhere).toContain('"lte":250');
    expect(response.recommendations[0].dish.name).toBe(
      "Paneer Biryani (Combo)"
    );
  });

  it("handles no matching results gracefully", async () => {
    const { client } = createMockPrisma([]);

    const response = await recommendFood(client, {
      query: "Suggest spicy vegan biryani under 50 in Bengaluru",
      page: 1,
      limit: 8,
    });

    expect(response.status).toBe("no_results");
    expect(response.recommendations).toEqual([]);
    expect(response.pagination).toEqual({
      page: 1,
      limit: 8,
      total: 0,
      totalPages: 0,
    });
  });

  it("supports pagination without loading extra pages", async () => {
    const { client } = createMockPrisma(SAMPLE_RECORDS);

    const pageOne = await recommendFood(client, {
      query: "vegetarian food",
      page: 1,
      limit: 2,
    });
    const pageTwo = await recommendFood(client, {
      query: "vegetarian food",
      page: 2,
      limit: 2,
    });

    expect(pageOne.recommendations).toHaveLength(2);
    expect(pageTwo.recommendations).toHaveLength(2);
    expect(pageOne.pagination.total).toBe(4);
    expect(pageOne.pagination.totalPages).toBe(2);
    expect(pageTwo.recommendations[0].rank).toBe(3);
  });
});

describe("POST /api/recommend validation and error handling", () => {
  it("rejects empty queries via schema and API handler", async () => {
    expect(RecommendRequestSchema.safeParse({ query: "   " }).success).toBe(
      false
    );

    const { client } = createMockPrisma([]);
    const req = new Request("http://localhost:3000/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "   " }),
    });

    const res = await handleRecommendRequest(req, client);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Invalid recommendation request.");
  });

  it("rejects malformed JSON and invalid pagination parameters", async () => {
    const { client } = createMockPrisma([]);

    const badJsonReq = new Request("http://localhost:3000/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    const badJsonRes = await handleRecommendRequest(badJsonReq, client);
    expect(badJsonRes.status).toBe(400);

    const badLimitReq = new Request("http://localhost:3000/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "dosa", limit: 99 }),
    });
    const badLimitRes = await handleRecommendRequest(badLimitReq, client);
    expect(badLimitRes.status).toBe(400);
  });

  it("returns structured recommendations on valid request", async () => {
    const { client } = createMockPrisma([SAMPLE_RECORDS[0]]);

    const req = new Request("http://localhost:3000/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "Suggest spicy vegetarian breakfast under 150 in Bengaluru",
      }),
    });

    const res = await handleRecommendRequest(req, client);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      recommendations: Array<{ dish: { id: string }; restaurant: { name: string } }>;
    };
    expect(body.status).toBe("ok");
    expect(body.recommendations[0].dish.id).toBe("D0001");
    expect(body.recommendations[0].restaurant.name).toBe("Chaat Hub 1");
  });

  it("handles database errors without leaking credentials", async () => {
    const failingPrisma: RecommendationPrismaClient = {
      dish: {
        findMany: vi.fn().mockRejectedValue(
          new Error("Connection failed to postgres://user:secret@host:5432/db")
        ),
      },
    };

    const req = new Request("http://localhost:3000/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "spicy vegetarian food" }),
    });

    const res = await handleRecommendRequest(req, failingPrisma);
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe(
      "Unable to fetch recommendations right now. Please try again shortly."
    );
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});
