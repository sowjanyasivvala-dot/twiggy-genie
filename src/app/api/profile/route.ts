import type { NextRequest } from "next/server";
import {
  handleGetProfile,
  handleUpdateProfile,
} from "@/services/profile-handlers";

export async function GET(request: NextRequest) {
  return handleGetProfile(request);
}

export async function PATCH(request: NextRequest) {
  return handleUpdateProfile(request);
}
