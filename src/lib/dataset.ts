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
