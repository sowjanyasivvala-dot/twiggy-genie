import { z } from "zod";
import { MAX_ITEM_QUANTITY, SessionIdSchema } from "@/schemas/commerce";
import { RecommendProfileSchema } from "@/schemas/recommendation";

export const AGENT_TOOL_NAMES = [
  "search_restaurants",
  "get_restaurant_menu",
  "recommend_dishes",
  "get_cart",
  "add_to_cart",
  "update_cart_quantity",
  "remove_from_cart",
  "place_order",
  "get_order_status",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

export const AgentSessionIdSchema = SessionIdSchema.refine(
  (value) => value.toLowerCase() !== "default",
  "Agent conversations require a dedicated sessionId and cannot use 'default'."
);

export const ConversationIdSchema = z
  .string()
  .trim()
  .min(1, "Conversation ID cannot be empty.")
  .max(64, "Conversation ID must be 64 characters or fewer.")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid conversation ID format.");

export const AgentChatRequestSchema = z
  .object({
    sessionId: AgentSessionIdSchema,
    conversationId: ConversationIdSchema.optional(),
    message: z
      .string()
      .trim()
      .min(1, "Please enter a message for Twiggy Genie.")
      .max(1000, "Message must be 1,000 characters or fewer."),
    confirmOrder: z.boolean().optional(),
    fallbackOnUnavailable: z.boolean().optional(),
    profile: RecommendProfileSchema.optional(),
  })
  .strict();

export const CreateConversationSchema = z
  .object({
    sessionId: AgentSessionIdSchema,
    title: z.string().trim().min(1).max(120).optional(),
    dietPreference: z.enum(["veg", "egg", "nonveg", "jain"]).optional(),
    budgetPreference: z.number().int().positive().max(100000).optional(),
    allergenPreferences: z.array(z.string().trim().min(1)).max(15).optional(),
  })
  .strict();

export type AgentChatRequest = z.infer<typeof AgentChatRequestSchema>;

export const SearchRestaurantsArgsSchema = z
  .object({
    city: z.string().trim().min(1).max(60).optional(),
    cuisine: z.string().trim().min(1).max(60).optional(),
    search: z.string().trim().min(1).max(120).optional(),
    isOpen: z.boolean().optional(),
    priceBand: z.number().int().min(1).max(4).optional(),
    limit: z.number().int().min(1).max(20).optional().default(8),
  })
  .strict();

export const GetRestaurantMenuArgsSchema = z
  .object({
    restaurantId: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^[a-zA-Z0-9_-]+$/, "Invalid restaurant ID."),
    vegType: z.enum(["veg", "egg", "nonveg"]).optional(),
    jainFriendly: z.boolean().optional(),
    maxPrice: z.number().int().positive().max(100000).optional(),
    excludeAllergens: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const RecommendDishesArgsSchema = z
  .object({
    query: z.string().trim().min(1).max(500),
    limit: z.number().int().min(1).max(12).optional().default(6),
    profile: RecommendProfileSchema.optional(),
  })
  .strict();

export const GetCartArgsSchema = z.object({}).strict();

export const AddToCartArgsSchema = z
  .object({
    dishId: z.string().trim().min(1).max(32).optional(),
    itemIndex: z.number().int().min(1).max(20).optional(),
    dishName: z.string().trim().min(1).max(120).optional(),
    quantity: z
      .number()
      .int("Quantity must be an integer.")
      .min(1, "Quantity must be at least 1.")
      .max(MAX_ITEM_QUANTITY, `Maximum quantity per dish is ${MAX_ITEM_QUANTITY}.`)
      .optional()
      .default(1),
  })
  .strict();

export const UpdateCartQuantityArgsSchema = z
  .object({
    dishId: z.string().trim().min(1).max(32).optional(),
    itemIndex: z.number().int().min(1).max(20).optional(),
    dishName: z.string().trim().min(1).max(120).optional(),
    quantity: z
      .number()
      .int("Quantity must be an integer.")
      .min(0, "Quantity cannot be negative.")
      .max(MAX_ITEM_QUANTITY, `Maximum quantity per dish is ${MAX_ITEM_QUANTITY}.`),
  })
  .strict();

export const RemoveFromCartArgsSchema = z
  .object({
    dishId: z.string().trim().min(1).max(32).optional(),
    itemIndex: z.number().int().min(1).max(20).optional(),
    dishName: z.string().trim().min(1).max(120).optional(),
    removeAll: z.boolean().optional().default(false),
  })
  .strict();

export const PlaceOrderArgsSchema = z
  .object({
    confirmed: z.boolean().optional().default(false),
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
    customerName: z.string().trim().min(1).max(100).optional(),
    deliveryAddress: z.string().trim().min(1).max(300).optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export const GetOrderStatusArgsSchema = z
  .object({
    orderId: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/, "Invalid order ID format.")
      .optional(),
  })
  .strict();
