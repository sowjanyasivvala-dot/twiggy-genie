import { z } from "zod";

export const DISCOVERY_MCP_TOOL_NAMES = [
  "search_restaurants",
  "get_restaurant_details",
  "search_dishes",
  "recommend_restaurants",
  "get_menu",
] as const;

export type DiscoveryMcpToolName = (typeof DISCOVERY_MCP_TOOL_NAMES)[number];

const SafeIdSchema = z
  .string()
  .trim()
  .min(1, "Restaurant ID is required.")
  .max(32, "Restaurant ID must be 32 characters or fewer.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid restaurant ID format.");

export const SearchRestaurantsInputSchema = z
  .object({
    city: z.string().trim().min(1).max(60).optional(),
    cuisine: z.string().trim().min(1).max(60).optional(),
    location: z.string().trim().min(1).max(100).optional(),
    maxBudget: z.number().int().positive().max(100000).optional(),
    priceBand: z.number().int().min(1).max(4).optional(),
    minRating: z.number().min(0).max(5).optional(),
    isOpen: z.boolean().optional(),
    search: z.string().trim().min(1).max(120).optional(),
    limit: z.number().int().min(1).max(20).optional().default(10),
  })
  .strict();

export const GetRestaurantDetailsInputSchema = z
  .object({
    restaurantId: SafeIdSchema,
    includeMenu: z.boolean().optional().default(true),
  })
  .strict();

export const SearchDishesInputSchema = z
  .object({
    query: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    cuisine: z.string().trim().min(1).max(60).optional(),
    category: z
      .enum(["breakfast", "lunch", "dinner", "snack", "dessert"])
      .optional(),
    vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
    jainFriendly: z.boolean().optional(),
    maxPrice: z.number().int().positive().max(100000).optional(),
    minRating: z.number().min(0).max(5).optional(),
    excludeAllergens: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    city: z.string().trim().min(1).max(60).optional(),
    isOpenOnly: z.boolean().optional().default(true),
    sortBy: z
      .enum(["rating", "price", "price_asc", "price_desc", "prep_minutes"])
      .optional(),
    limit: z.number().int().min(1).max(20).optional().default(10),
  })
  .strict();

export const RecommendRestaurantsInputSchema = z
  .object({
    query: z.string().trim().min(1).max(400).optional(),
    cuisine: z.string().trim().min(1).max(60).optional(),
    location: z.string().trim().min(1).max(60).optional(),
    city: z.string().trim().min(1).max(60).optional(),
    maxBudget: z.number().int().positive().max(100000).optional(),
    vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
    jainFriendly: z.boolean().optional(),
    excludedAllergens: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    minRating: z.number().min(0).max(5).optional(),
    limit: z.number().int().min(1).max(15).optional().default(6),
  })
  .strict();

export const GetMenuInputSchema = z
  .object({
    restaurantId: SafeIdSchema,
    vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
    jainFriendly: z.boolean().optional(),
    maxPrice: z.number().int().positive().max(100000).optional(),
    excludeAllergens: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
