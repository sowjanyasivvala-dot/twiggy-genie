import type { NextRequest } from "next/server";
import { handleListRestaurants } from "@/services/commerce-handlers";

export async function GET(request: NextRequest) {
  return handleListRestaurants(request);
}
