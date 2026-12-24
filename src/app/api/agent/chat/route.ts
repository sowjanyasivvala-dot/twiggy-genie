import type { NextRequest } from "next/server";
import { handleAgentChat } from "@/agents/agent-handler";

export async function POST(request: NextRequest) {
  return handleAgentChat(request);
}
