import type { NextRequest } from "next/server";
import {
  handleGetOrder,
  handleTransitionOrderStatus,
} from "@/services/commerce-handlers";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleGetOrder(request, id);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleTransitionOrderStatus(request, id);
}
