import type { NextRequest } from "next/server";
import {
  handleCreateConversation,
  handleListConversations,
} from "@/agents/conversation-handlers";

export async function GET(request: NextRequest) {
  return handleListConversations(request);
}

export async function POST(request: NextRequest) {
  return handleCreateConversation(request);
}
