import type { NextRequest } from "next/server";
import { handleSearchDishes } from "@/services/commerce-handlers";

export async function GET(request: NextRequest) {
  return handleSearchDishes(request);
}
