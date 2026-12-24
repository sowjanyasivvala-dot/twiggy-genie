import type { NextRequest } from "next/server";
import { handleCreateOrder } from "@/services/commerce-handlers";

export async function POST(request: NextRequest) {
  return handleCreateOrder(request);
}
