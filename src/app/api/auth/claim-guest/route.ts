import type { NextRequest } from "next/server";
import { handleClaimGuestSession } from "@/services/profile-handlers";

export async function POST(request: NextRequest) {
  return handleClaimGuestSession(request);
}
