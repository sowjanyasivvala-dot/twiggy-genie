import { NextResponse } from "next/server";
import { getGeminiConfiguration } from "@/agents/gemini-client";
import { verifyOfficialDatasetCompliance } from "@/lib/dataset";
import { logError } from "@/lib/logger";
import { getPrismaClient } from "@/lib/prisma";

export interface HealthPrismaClient {
  restaurant: { count: () => Promise<number> };
  dish: { count: () => Promise<number> };
}

export async function handleHealthCheck(
  prismaClient?: HealthPrismaClient
): Promise<NextResponse> {
  const gemini = getGeminiConfiguration();
  const startedAt = performance.now();

  try {
    const prisma =
      prismaClient ?? (getPrismaClient() as unknown as HealthPrismaClient);
    const [restaurants, dishes] = await Promise.all([
      prisma.restaurant.count(),
      prisma.dish.count(),
    ]);
    const dbLatencyMs = Number((performance.now() - startedAt).toFixed(2));
    const datasetOk = restaurants === 120 && dishes === 3000;
    const compliance = !prismaClient
      ? verifyOfficialDatasetCompliance()
      : null;

    return NextResponse.json(
      {
        status: "ok",
        database: "connected",
        dbLatencyMs,
        datasetCompliant: compliance ? compliance.compliant && datasetOk : datasetOk,
        catalog: { restaurants, dishes },
        gemini: {
          configured: gemini.configured,
          model: gemini.model,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    logError("healthcheck_db_failed", error);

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
