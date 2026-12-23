import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAndValidateOfficialDataset } from "../src/lib/dataset";
import { createPrismaClient } from "../src/lib/prisma";
import type { OfficialDish, OfficialRestaurant } from "../src/schemas/dataset";

export interface SeedClient {
  restaurant: {
    upsert: (args: {
      where: { id: string };
      create: OfficialRestaurant;
      update: Omit<OfficialRestaurant, "id">;
    }) => Promise<unknown>;
  };
  dish: {
    upsert: (args: {
      where: { id: string };
      create: OfficialDish;
      update: Omit<OfficialDish, "id">;
    }) => Promise<unknown>;
  };
  $transaction: <T>(operations: Promise<T>[]) => Promise<T[]>;
}

export interface SeedSummary {
  restaurantsImported: number;
  dishesImported: number;
  intentsValidated: number;
  errors: string[];
}

const BATCH_SIZE = 100;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Validates the official JSON dataset and idempotently upserts restaurants
 * before dishes so re-runs never create duplicates.
 */
export async function seedDatabase(
  prisma: SeedClient,
  dataDir?: string
): Promise<SeedSummary> {
  const { restaurants, dishes, intents, errors } =
    loadAndValidateOfficialDataset(dataDir);

  if (errors.length > 0) {
    throw new Error(
      `Dataset validation failed with ${errors.length} error(s):\n${errors.slice(0, 10).join("\n")}`
    );
  }

  // Insert/update all restaurants before dishes to satisfy foreign key constraints.
  for (const batch of chunkArray(restaurants, BATCH_SIZE)) {
    await prisma.$transaction(
      batch.map((restaurant) => {
        const { id, ...fields } = restaurant;
        return prisma.restaurant.upsert({
          where: { id },
          create: restaurant,
          update: fields,
        });
      })
    );
  }

  for (const batch of chunkArray(dishes, BATCH_SIZE)) {
    await prisma.$transaction(
      batch.map((dish) => {
        const { id, ...fields } = dish;
        return prisma.dish.upsert({
          where: { id },
          create: dish,
          update: fields,
        });
      })
    );
  }

  return {
    restaurantsImported: restaurants.length,
    dishesImported: dishes.length,
    intentsValidated: intents.length,
    errors,
  };
}

async function main() {
  const connectionUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionUrl) {
    console.error(
      "Missing DIRECT_URL or DATABASE_URL in environment. Create a .env file from .env.example before running seed."
    );
    process.exitCode = 1;
    return;
  }

  const prisma = createPrismaClient(connectionUrl);
  try {
    const summary = await seedDatabase(prisma);
    console.log(
      `Seed completed successfully: ${summary.restaurantsImported} restaurants, ${summary.dishesImported} dishes imported (${summary.intentsValidated} intents validated, ${summary.errors.length} validation errors).`
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectExecution =
  !process.env.VITEST &&
  Boolean(
    process.argv[1] &&
      path.resolve(process.argv[1]) ===
        path.resolve(fileURLToPath(import.meta.url))
  );

if (isDirectExecution) {
  main().catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  });
}
