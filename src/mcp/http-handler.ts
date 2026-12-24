import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextResponse } from "next/server";
import { DISCOVERY_MCP_TOOL_NAMES } from "@/mcp/schemas/discovery";
import { createDiscoveryMcpServer } from "@/mcp/server";
import type { DiscoveryPrismaClient } from "@/mcp/tools/discovery-tools";

/**
 * Handles Next.js App Router HTTP requests (`POST`, `GET`, `DELETE`) for the
 * Twiggy Genie Streamable HTTP MCP server at `/api/mcp`.
 */
export async function handleMcpHttpRequest(
  request: Request,
  prismaClient?: DiscoveryPrismaClient
): Promise<Response> {
  if (request.method === "GET") {
    const accept = request.headers.get("accept") ?? "";
    if (accept.includes("text/event-stream")) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message:
              "Method Not Allowed: Stateless /api/mcp operates via JSON-RPC POST requests.",
          },
          id: null,
        },
        { status: 405, headers: { Allow: "GET, POST" } }
      );
    }

    return NextResponse.json(
      {
        status: "ok",
        server: "twiggy-genie-discovery-mcp",
        version: "0.2.0",
        transport: "streamable-http",
        endpoint: "/api/mcp",
        tools: [...DISCOVERY_MCP_TOOL_NAMES],
      },
      { status: 200 }
    );
  }

  if (request.method === "DELETE") {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message:
            "Method Not Allowed: Stateless /api/mcp does not maintain HTTP session state.",
        },
        id: null,
      },
      { status: 405, headers: { Allow: "GET, POST" } }
    );
  }

  const server = createDiscoveryMcpServer(prismaClient);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    const safeMessage =
      error instanceof Error
        ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
        : "Unknown MCP transport error";
    console.error("HTTP MCP Server error:", safeMessage);

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal MCP server error.",
        },
        id: null,
      },
      { status: 500 }
    );
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}
