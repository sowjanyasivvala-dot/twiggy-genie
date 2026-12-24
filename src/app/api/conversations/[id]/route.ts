import type { NextRequest } from "next/server";
import {
  handleDeleteConversation,
  handleGetConversation,
} from "@/agents/conversation-handlers";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleGetConversation(request, id);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleDeleteConversation(request, id);
}
