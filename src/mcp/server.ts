import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AgentPrismaClient } from "@/agents/agent-tools";
import {
  getAgentMemoryStore,
  type ConversationMemoryStore,
} from "@/agents/conversation-memory";
import { getPrismaClient } from "@/lib/prisma";
import {
  registerDiscoveryMcpTools,
  type DiscoveryPrismaClient,
} from "@/mcp/tools/discovery-tools";
import {
  registerTwiggyCommerceTools,
  type McpTurnContext,
} from "@/mcp/tools/register-commerce-tools";
import { AgentSessionIdSchema } from "@/schemas/agent";
import { CommerceServiceError } from "@/services/commerce-helpers";

export interface CreateTwiggyMcpServerOptions {
  sessionId: string;
  prisma?: AgentPrismaClient;
  memoryStore?: ConversationMemoryStore;
  getTurnContext?: () => McpTurnContext;
}

/**
 * Creates a session-bound Twiggy Genie MCP server exposing validated
 * restaurant, menu, recommendation, cart, and order tools.
 */
export function createTwiggyMcpServer(options: CreateTwiggyMcpServerOptions): {
  server: McpServer;
  sessionId: string;
} {
  const parsedSession = AgentSessionIdSchema.safeParse(options.sessionId);
  if (!parsedSession.success) {
    throw new CommerceServiceError(
      400,
      "INVALID_SESSION_ID",
      parsedSession.error.issues[0]?.message ?? "Invalid MCP session ID."
    );
  }

  const server = new McpServer({
    name: "twiggy-genie-mcp",
    version: "0.1.0",
  });

  const prisma =
    options.prisma ?? (getPrismaClient() as unknown as AgentPrismaClient);
  const memoryStore = options.memoryStore ?? getAgentMemoryStore();

  registerTwiggyCommerceTools(server, {
    sessionId: parsedSession.data,
    prisma,
    memoryStore,
    getTurnContext: options.getTurnContext,
  });

  return {
    server,
    sessionId: parsedSession.data,
  };
}

/**
 * Creates a stateless HTTP-compatible Twiggy Genie MCP server exposing public
 * restaurant discovery, dish search, menu retrieval, and recommendation tools
 * without exposing private conversation, cart, or credential data.
 */
export function createDiscoveryMcpServer(
  prismaClient?: DiscoveryPrismaClient
): McpServer {
  const server = new McpServer({
    name: "twiggy-genie-discovery-mcp",
    version: "0.2.0",
  });

  const prisma =
    prismaClient ?? (getPrismaClient() as unknown as DiscoveryPrismaClient);

  registerDiscoveryMcpTools(server, prisma);
  return server;
}
