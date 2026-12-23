import { describe, expect, it } from "vitest";
import { loadAndValidateOfficialDataset } from "@/lib/dataset";
import { createPrismaClient } from "@/lib/prisma";
import { VEG_TYPES } from "@/schemas/dataset";
import { seedDatabase, type SeedClient } from "../prisma/seed";

describe("Official Twiggy Genie dataset", () => {
  const dataset = loadAndValidateOfficialDataset();

  it("loads the exact expected counts with zero validation errors", () => {
    expect(dataset.errors).toEqual([]);
    expect(dataset.restaurants).toHaveLength(120);
    expect(dataset.dishes).toHaveLength(3000);
    expect(dataset.intents).toHaveLength(40);
  });

  it("enforces unique restaurant and dish IDs", () => {
    const restaurantIds = new Set(dataset.restaurants.map((r) => r.id));
    const dishIds = new Set(dataset.dishes.map((d) => d.id));

    expect(restaurantIds.size).toBe(dataset.restaurants.length);
    expect(dishIds.size).toBe(dataset.dishes.length);
  });

  it("ensures every dish references an existing restaurant", () => {
    const restaurantIds = new Set(dataset.restaurants.map((r) => r.id));
    for (const dish of dataset.dishes) {
      expect(restaurantIds.has(dish.restaurant_id)).toBe(true);
    }
  });

  it("validates veg_type, spice_level, and price values", () => {
    const allowedVegTypes = new Set<string>(VEG_TYPES);

    for (const dish of dataset.dishes) {
      expect(allowedVegTypes.has(dish.veg_type)).toBe(true);
      expect(Number.isInteger(dish.spice_level)).toBe(true);
      expect(dish.spice_level).toBeGreaterThanOrEqual(0);
      expect(dish.spice_level).toBeLessThanOrEqual(5);
      expect(Number.isInteger(dish.price)).toBe(true);
      expect(dish.price).toBeGreaterThan(0);
    }
  });

  it("preserves canonical records R001 and D0001", () => {
    const r001 = dataset.restaurants.find((r) => r.id === "R001");
    const d0001 = dataset.dishes.find((d) => d.id === "D0001");

    expect(r001).toEqual({
      id: "R001",
      name: "Chaat Hub 1",
      city: "Bengaluru",
      cuisine: "South Indian",
      description: "South Indian favourites in Bengaluru, cooked fresh.",
      lat: 13.04221,
      lng: 77.61355,
      rating: 4.7,
      open_hours: "10:00-23:00",
      is_open: true,
      price_band: 2,
    });

    expect(d0001).toEqual({
      id: "D0001",
      restaurant_id: "R001",
      name: "Mysore Masala Dosa",
      veg_type: "veg",
      jain_friendly: false,
      spice_level: 4,
      allergens: [],
      price: 343,
      prep_minutes: 10,
      rating: 4.1,
    });
  });

  it("executes repeatable idempotent upserts (restaurants before dishes)", async () => {
    const restaurantsStore = new Map<string, unknown>();
    const dishesStore = new Map<string, unknown>();
    const operationOrder: string[] = [];

    const fakePrisma: SeedClient = {
      restaurant: {
        upsert: async ({ where, create }) => {
          operationOrder.push("restaurant");
          restaurantsStore.set(where.id, create);
          return create;
        },
      },
      dish: {
        upsert: async ({ where, create }) => {
          operationOrder.push("dish");
          dishesStore.set(where.id, create);
          return create;
        },
      },
      $transaction: async (operations) => Promise.all(operations),
    };

    const first = await seedDatabase(fakePrisma);
    expect(operationOrder.lastIndexOf("restaurant")).toBeLessThan(
      operationOrder.indexOf("dish")
    );

    operationOrder.length = 0;
    const second = await seedDatabase(fakePrisma);
    expect(operationOrder.lastIndexOf("restaurant")).toBeLessThan(
      operationOrder.indexOf("dish")
    );

    expect(first).toEqual({
      restaurantsImported: 120,
      dishesImported: 3000,
      intentsValidated: 40,
      errors: [],
    });
    expect(second).toEqual(first);
    expect(restaurantsStore.size).toBe(120);
    expect(dishesStore.size).toBe(3000);
  });

  const testDbUrl = process.env.TEST_DATABASE_URL;
  const isSafeTestDb =
    Boolean(testDbUrl) && testDbUrl !== process.env.DATABASE_URL;

  it.skipIf(!isSafeTestDb)(
    "seeds idempotently twice against TEST_DATABASE_URL without duplicates",
    async () => {
      const prisma = createPrismaClient(testDbUrl);
      try {
        await seedDatabase(prisma);
        await seedDatabase(prisma);

        const [restaurantCount, dishCount] = await Promise.all([
          prisma.restaurant.count(),
          prisma.dish.count(),
        ]);

        expect(restaurantCount).toBe(120);
        expect(dishCount).toBe(3000);
      } finally {
        await prisma.$disconnect();
      }
    }
  );
});
