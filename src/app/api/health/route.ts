import { NextResponse } from "next/server";
import { getGeminiConfiguration } from "@/agents/gemini-client";
import { getPrismaClient } from "@/lib/prisma";

export interface HealthPrismaClient {
  restaurant: { count: () => Promise<number> };
  dish: { count: () => Promise<number> };
}

export async function handleHealthCheck(
  prismaClient?: HealthPrismaClient
): Promise<NextResponse> {
  const gemini = getGeminiConfiguration();

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as HealthPrismaClient);
    const [restaurants, dishes] = await Promise.all([
      prisma.restaurant.count(),
      prisma.dish.count(),
    ]);

    return NextResponse.json(
      {
        status: "ok",
        database: "connected",
        catalog: { restaurants, dishes },
        gemini: {
          configured: gemini.configured,
          model: gemini.model,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const safeMessage =
      error instanceof Error
        ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
        : "Unknown database error";
    console.error("Healthcheck DB error:", safeMessage);

    return NextResponse.json(
      {
        status: "degraded",
        database: "unavailable",
        gemini: {
          configured: gemini.configured,
          model: gemini.model,
        },
      },
      { status: 503 }
    );
  }
}

export async function GET() {
  return handleHealthCheck();
}
