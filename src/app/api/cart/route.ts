import type { NextRequest } from "next/server";
import {
  handleAddToCart,
  handleDeleteCart,
  handleGetCart,
  handleUpdateCart,
} from "@/services/commerce-handlers";

export async function GET(request: NextRequest) {
  return handleGetCart(request);
}

export async function POST(request: NextRequest) {
  return handleAddToCart(request);
}

export async function PATCH(request: NextRequest) {
  return handleUpdateCart(request);
}

export async function DELETE(request: NextRequest) {
  return handleDeleteCart(request);
}
