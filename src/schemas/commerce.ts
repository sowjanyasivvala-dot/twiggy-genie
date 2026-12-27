import { z } from "zod";

export const MAX_ITEM_QUANTITY = 50;

export const SessionIdSchema = z
  .string()
  .trim()
  .min(1, "Session ID cannot be empty.")
  .max(128, "Session ID must be 128 characters or fewer.")
  .regex(
    /^[a-zA-Z0-9_-]+$/,
    "Session ID may only contain letters, numbers, underscores, and hyphens."
  );

export const RestaurantIdSchema = z
  .string()
  .trim()
  .min(1, "Restaurant ID is required.")
  .max(32, "Restaurant ID must be 32 characters or fewer.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid restaurant ID format.");

export const OrderIdSchema = z
  .string()
  .trim()
  .min(1, "Order ID is required.")
  .max(64, "Order ID must be 64 characters or fewer.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid order ID format.");

export const RestaurantsQuerySchema = z.object({
  city: z.string().trim().min(1).max(60).optional(),
  cuisine: z.string().trim().min(1).max(60).optional(),
  location: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  isOpen: z.enum(["true", "false"]).optional(),
  priceBand: z.coerce.number().int().min(1).max(4).optional(),
  maxPriceBand: z.coerce.number().int().min(1).max(4).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sortBy: z.enum(["rating", "price_band", "name"]).optional(),
  page: z.coerce.number().int().min(1).max(50).optional().default(1),
  limit: z.coerce.number().int().min(1).max(120).optional().default(20),
});

export const DishesSearchQuerySchema = z.object({
  query: z.string().trim().min(1).max(120).optional(),
  city: z.string().trim().min(1).max(60).optional(),
  cuisine: z.string().trim().min(1).max(60).optional(),
  vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
  jainFriendly: z.enum(["true", "false"]).optional(),
  maxBudget: z.coerce.number().int().positive().max(100000).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  excludeAllergens: z.string().trim().max(200).optional(),
  isOpenOnly: z.enum(["true", "false"]).optional().default("true"),
  category: z
    .enum(["breakfast", "lunch", "dinner", "snack", "dessert"])
    .optional(),
  sortBy: z
    .enum(["rating", "price_asc", "price_desc", "prep_minutes"])
    .optional()
    .default("rating"),
  page: z.coerce.number().int().min(1).max(100).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const OrdersQuerySchema = z.object({
  sessionId: SessionIdSchema,
  status: z
    .enum([
      "confirmed",
      "preparing",
      "out_for_delivery",
      "delivered",
      "cancelled",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).max(50).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const UpdateOrderStatusSchema = z.object({
  sessionId: SessionIdSchema.optional(),
  status: z.enum([
    "confirmed",
    "preparing",
    "out_for_delivery",
    "delivered",
    "cancelled",
  ]),
  note: z.string().trim().min(1).max(240).optional(),
});

export const MenuQuerySchema = z.object({
  vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
  jainFriendly: z.enum(["true", "false"]).optional(),
  maxPrice: z.coerce.number().int().positive().max(100000).optional(),
  excludeAllergens: z.string().trim().max(200).optional(),
  search: z.string().trim().min(1).max(120).optional(),
});

// Client-supplied price fields are intentionally ignored/stripped so totals are always derived from DB prices.
export const AddToCartSchema = z.object({
  dishId: z
    .string()
    .trim()
    .min(1, "Dish ID is required.")
    .max(32, "Dish ID must be 32 characters or fewer."),
  quantity: z
    .number()
    .int("Quantity must be an integer.")
    .min(1, "Quantity must be at least 1.")
    .max(MAX_ITEM_QUANTITY, `Maximum quantity per dish is ${MAX_ITEM_QUANTITY}.`)
    .optional()
    .default(1),
  replaceCart: z.boolean().optional().default(false),
  sessionId: SessionIdSchema.optional(),
});

export const UpdateCartSchema = z.object({
  dishId: z
    .string()
    .trim()
    .min(1, "Dish ID is required.")
    .max(32, "Dish ID must be 32 characters or fewer."),
  quantity: z
    .number()
    .int("Quantity must be an integer.")
    .min(0, "Quantity cannot be negative.")
    .max(MAX_ITEM_QUANTITY, `Maximum quantity per dish is ${MAX_ITEM_QUANTITY}.`),
  sessionId: SessionIdSchema.optional(),
});

export const DeleteCartSchema = z.object({
  dishId: z.string().trim().min(1).max(32).optional(),
  sessionId: SessionIdSchema.optional(),
});

export const CreateOrderSchema = z.object({
  sessionId: SessionIdSchema.optional(),
  idempotencyKey: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(
      /^[a-zA-Z0-9_.:-]+$/,
      "Idempotency key contains unsupported characters."
    )
    .optional(),
  customerName: z
    .string()
    .trim()
    .min(1, "Customer name cannot be blank.")
    .max(100, "Customer name must be 100 characters or fewer.")
    .optional(),
  deliveryAddress: z
    .string()
    .trim()
    .min(1, "Delivery address cannot be blank.")
    .max(300, "Delivery address must be 300 characters or fewer.")
    .optional(),
  deliveryLat: z.number().finite().min(-90).max(90).optional(),
  deliveryLng: z.number().finite().min(-180).max(180).optional(),
  notes: z
    .string()
    .trim()
    .max(300, "Notes must be 300 characters or fewer.")
    .optional(),
});

export type RestaurantsQuery = z.infer<typeof RestaurantsQuerySchema>;
export type DishesSearchQuery = z.infer<typeof DishesSearchQuerySchema>;
export type MenuQuery = z.infer<typeof MenuQuerySchema>;
export type OrdersQuery = z.infer<typeof OrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof UpdateOrderStatusSchema>;
export type AddToCartInput = z.infer<typeof AddToCartSchema>;
export type UpdateCartInput = z.infer<typeof UpdateCartSchema>;
export type DeleteCartInput = z.infer<typeof DeleteCartSchema>;
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
