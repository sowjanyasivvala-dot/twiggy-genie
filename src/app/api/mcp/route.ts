import type { NextRequest } from "next/server";
import { handleMcpHttpRequest } from "@/mcp/http-handler";

export async function POST(request: NextRequest) {
  return handleMcpHttpRequest(request);
}

export async function GET(request: NextRequest) {
  return handleMcpHttpRequest(request);
}

export async function DELETE(request: NextRequest) {
  return handleMcpHttpRequest(request);
}
