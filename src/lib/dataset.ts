import fs from "node:fs";
import path from "node:path";
import {
  DishSchema,
  IntentSchema,
  RestaurantSchema,
  type OfficialDish,
  type OfficialIntent,
  type OfficialRestaurant,
} from "@/schemas/dataset";

export interface DatasetValidationResult {
  restaurants: OfficialRestaurant[];
  dishes: OfficialDish[];
  intents: OfficialIntent[];
  errors: string[];
}

function readJsonArray(filePath: string): unknown[] {
  const raw = fs.readFileSync(filePath, "utf-8");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array in ${filePath}`);
  }
  return parsed;
}

/**
 * Loads and validates the canonical JSON dataset files without executing or
 * altering untrusted restaurant descriptions or intent strings.
 */
export function loadAndValidateOfficialDataset(
  dataDir = path.resolve(process.cwd(), "data")
): DatasetValidationResult {
  const errors: string[] = [];

  const rawRestaurants = readJsonArray(path.join(dataDir, "restaurants.json"));
  const rawDishes = readJsonArray(path.join(dataDir, "dishes.json"));
  const rawIntents = readJsonArray(path.join(dataDir, "intents.json"));

  const restaurants: OfficialRestaurant[] = [];
  const restaurantIds = new Set<string>();

  rawRestaurants.forEach((item, index) => {
    const result = RestaurantSchema.safeParse(item);
    if (!result.success) {
      errors.push(
        `Restaurant[${index}]: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`
      );
      return;
    }
    if (restaurantIds.has(result.data.id)) {
      errors.push(`Duplicate restaurant id: ${result.data.id}`);
      return;
    }
    restaurantIds.add(result.data.id);
    restaurants.push(result.data);
  });

  const dishes: OfficialDish[] = [];
  const dishIds = new Set<string>();

  rawDishes.forEach((item, index) => {
    const result = DishSchema.safeParse(item);
    if (!result.success) {
      errors.push(
        `Dish[${index}]: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`
      );
      return;
    }
    if (dishIds.has(result.data.id)) {
      errors.push(`Duplicate dish id: ${result.data.id}`);
      return;
    }
    if (!restaurantIds.has(result.data.restaurant_id)) {
      errors.push(
        `Dish ${result.data.id} references missing restaurant_id: ${result.data.restaurant_id}`
      );
      return;
    }
    dishIds.add(result.data.id);
    dishes.push(result.data);
  });

  const intents: OfficialIntent[] = [];
  const intentIds = new Set<number>();

  rawIntents.forEach((item, index) => {
    const result = IntentSchema.safeParse(item);
    if (!result.success) {
      errors.push(
        `Intent[${index}]: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`
      );
      return;
    }
    if (intentIds.has(result.data.id)) {
      errors.push(`Duplicate intent id: ${result.data.id}`);
      return;
    }
    intentIds.add(result.data.id);
    intents.push(result.data);
  });

  return { restaurants, dishes, intents, errors };
}

export const EXPECTED_OFFICIAL_CITIES = [
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Pune",
] as const;

export interface DatasetComplianceReport {
  compliant: boolean;
  restaurantCount: number;
  dishCount: number;
  intentCount: number;
  cities: string[];
  minDishesPerRestaurant: number;
  maxDishesPerRestaurant: number;
  duplicateRestaurantIds: number;
  duplicateDishIds: number;
  orphanedDishes: number;
  validationErrors: string[];
}

/**
 * Verifies strict compliance against the official twiggy_genie_v1 dataset rules
 * (120 restaurants, 3,000 dishes, 25 dishes per restaurant, 6 cities, 40 intents,
 * zero duplicate IDs, and zero orphaned dishes).
 */
export function verifyOfficialDatasetCompliance(
  dataDir = path.resolve(process.cwd(), "data")
): DatasetComplianceReport {
  const { restaurants, dishes, intents, errors } =
    loadAndValidateOfficialDataset(dataDir);

  const dishesPerRestaurant = new Map<string, number>();
  for (const r of restaurants) {
    dishesPerRestaurant.set(r.id, 0);
  }

  let orphanedDishes = 0;
  for (const d of dishes) {
    if (!dishesPerRestaurant.has(d.restaurant_id)) {
      orphanedDishes += 1;
      continue;
    }
    dishesPerRestaurant.set(
      d.restaurant_id,
      (dishesPerRestaurant.get(d.restaurant_id) ?? 0) + 1
    );
  }

  const counts = Array.from(dishesPerRestaurant.values());
  const minDishesPerRestaurant = counts.length > 0 ? Math.min(...counts) : 0;
  const maxDishesPerRestaurant = counts.length > 0 ? Math.max(...counts) : 0;

  const cities = Array.from(new Set(restaurants.map((r) => r.city))).sort(
    (a, b) => a.localeCompare(b)
  );

  const duplicateRestaurantIds = errors.filter((e) =>
    e.startsWith("Duplicate restaurant id:")
  ).length;
  const duplicateDishIds = errors.filter((e) =>
    e.startsWith("Duplicate dish id:")
  ).length;

  const hasAllSixCities =
    cities.length === EXPECTED_OFFICIAL_CITIES.length &&
    EXPECTED_OFFICIAL_CITIES.every((c) => cities.includes(c));

  const compliant =
    errors.length === 0 &&
    restaurants.length === 120 &&
    dishes.length === 3000 &&
    intents.length === 40 &&
    minDishesPerRestaurant === 25 &&
    maxDishesPerRestaurant === 25 &&
    orphanedDishes === 0 &&
    hasAllSixCities;

  return {
    compliant,
    restaurantCount: restaurants.length,
    dishCount: dishes.length,
    intentCount: intents.length,
    cities,
    minDishesPerRestaurant,
    maxDishesPerRestaurant,
    duplicateRestaurantIds,
    duplicateDishIds,
    orphanedDishes,
    validationErrors: errors,
  };
}
