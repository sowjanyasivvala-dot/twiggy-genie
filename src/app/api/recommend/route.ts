import type { NextRequest } from "next/server";
import { handleRecommendRequest } from "@/services/recommend-handler";

export async function POST(request: NextRequest) {
  return handleRecommendRequest(request);
}
