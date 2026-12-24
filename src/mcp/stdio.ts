import "dotenv/config";
import crypto from "node:crypto";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getPrismaClient } from "@/lib/prisma";
import { createTwiggyMcpServer } from "@/mcp/server";

function resolveStdioSessionId(): string {
  const configured = process.env.MCP_SESSION_ID?.trim();
  if (configured && configured.length > 0) {
    return configured;
  }
  return `mcp_${crypto.randomUUID().replace(/-/g, "")}`;
}

async function main() {
  const sessionId = resolveStdioSessionId();
  const prisma = getPrismaClient();
  const { server } = createTwiggyMcpServer({ sessionId });

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Never log to stdout in stdio transport mode; stdout carries MCP JSON-RPC frames.
  console.error(
    `[twiggy-genie-mcp] Stdio server listening (session=${sessionId}).`
  );

  const shutdown = async () => {
    await server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

main().catch((error) => {
  const safeMessage =
    error instanceof Error
      ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
      : "Unknown startup error";
  console.error("[twiggy-genie-mcp] Fatal error:", safeMessage);
  process.exit(1);
});
