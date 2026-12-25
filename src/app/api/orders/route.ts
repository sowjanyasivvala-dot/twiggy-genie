import type { NextRequest } from "next/server";
import { handleCreateOrder, handleListOrders } from "@/services/commerce-handlers";

export async function GET(request: NextRequest) {
  return handleListOrders(request);
}

export async function POST(request: NextRequest) {
  return handleCreateOrder(request);
}
