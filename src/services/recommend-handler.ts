import { NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/prisma";
import { RecommendRequestSchema } from "@/schemas/recommendation";
import {
  recommendFood,
  type RecommendationPrismaClient,
} from "@/services/recommendation-engine";

/**
 * Handles POST /api/recommend requests with schema validation, structured error
 * responses, and dependency-injectable Prisma access for testability.
 */
export async function handleRecommendRequest(
  request: Request,
  prismaClient?: RecommendationPrismaClient
): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "Invalid JSON request body.",
      },
      { status: 400 }
    );
  }

  const parsed = RecommendRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid recommendation request.",
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join(".") || "body",
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const prisma = prismaClient ?? getPrismaClient();
    const result = await recommendFood(prisma, parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const safeMessage =
      error instanceof Error
        ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
        : "Unknown error";
    console.error("Recommendation API error:", safeMessage);
    return NextResponse.json(
      {
        error:
          "Unable to fetch recommendations right now. Please try again shortly.",
      },
      { status: 500 }
    );
  }
}
