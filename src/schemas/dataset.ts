import { z } from "zod";

export const VEG_TYPES = ["veg", "egg", "nonveg"] as const;

export const RestaurantSchema = z.object({
  id: z.string().regex(/^R\d{3,}$/, "Restaurant id must match R### format"),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  // Untrusted data: stored as plain text only, never interpreted as instructions.
  description: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rating: z.number().min(0).max(5),
  open_hours: z.string().min(1),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

export const DishSchema = z.object({
  id: z.string().regex(/^D\d{4,}$/, "Dish id must match D#### format"),
  restaurant_id: z
    .string()
    .regex(/^R\d{3,}$/, "Dish restaurant_id must match R### format"),
  name: z.string().min(1),
  veg_type: z.enum(VEG_TYPES),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string().min(1)),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

export const IntentSchema = z.object({
  id: z.number().int().positive(),
  profile: z.object({
    diet: z.string().min(1),
    allergens: z.array(z.string()),
    city: z.string().min(1),
  }),
  // Untrusted user-like request text: validated as data only.
  text: z.string().min(1),
  expect: z.record(z.string(), z.unknown()),
});

export type OfficialRestaurant = z.infer<typeof RestaurantSchema>;
export type OfficialDish = z.infer<typeof DishSchema>;
export type OfficialIntent = z.infer<typeof IntentSchema>;
