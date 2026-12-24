import { z } from "zod";

export const RecommendProfileSchema = z
  .object({
    diet: z.enum(["veg", "egg", "nonveg", "jain"]).optional(),
    allergens: z.array(z.string().trim().min(1)).max(15).optional(),
    city: z.string().trim().min(1).max(60).optional(),
    maxBudget: z.number().int().positive().max(100000).optional(),
  })
  .strict();

export const RecommendRequestSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(1, "Please enter a food request or craving.")
      .max(500, "Query must be 500 characters or fewer."),
    page: z.number().int().min(1).max(50).optional().default(1),
    limit: z.number().int().min(1).max(20).optional().default(8),
    profile: RecommendProfileSchema.optional(),
  })
  .strict();

export type RecommendRequest = z.infer<typeof RecommendRequestSchema>;
