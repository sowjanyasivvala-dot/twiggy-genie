import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { ToolExecutionOutcome } from "@/agents/agent-tools";
import {
  createTwiggyMcpServer,
  type CreateTwiggyMcpServerOptions,
} from "@/mcp/server";

export interface McpDiscoveredTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: unknown;
}

export interface TwiggyMcpToolClient {
  readonly sessionId: string;
  listTools(): Promise<McpDiscoveredTool[]>;
  callTool(
    toolName: string,
    args: Record<string, unknown>
  ): Promise<ToolExecutionOutcome>;
  close(): Promise<void>;
}

/**
 * Connects an official MCP Client to a session-bound Twiggy McpServer over an
 * in-memory JSON-RPC transport for in-process agent tool execution and testing.
 */
export async function createTwiggyMcpClient(
  options: CreateTwiggyMcpServerOptions
): Promise<TwiggyMcpToolClient> {
  const { server, sessionId } = createTwiggyMcpServer(options);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  const client = new Client({
    name: "twiggy-genie-agent-client",
    version: "0.1.0",
  });

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return {
    sessionId,
    async listTools() {
      const result = await client.listTools();
      return result.tools.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
    },
    async callTool(toolName, args) {
      try {
        const result = await client.callTool({
          name: toolName,
          arguments: args,
        });

        const contentItems = Array.isArray(result.content)
          ? result.content
          : [];
        const textBlock = contentItems.find(
          (item): item is { type: "text"; text: string } =>
            typeof item === "object" &&
            item !== null &&
            "type" in item &&
            item.type === "text" &&
            "text" in item &&
            typeof item.text === "string"
        );

        if (textBlock) {
          const parsed = JSON.parse(textBlock.text) as ToolExecutionOutcome;
          if (parsed && typeof parsed === "object" && "actionResult" in parsed) {
            return parsed;
          }
        }

        const fallbackMessage =
          textBlock?.text ?? "Tool completed without a structured payload.";
        return {
          toolName,
          detectedIntent: result.isError ? "tool_error" : toolName,
          llmPayload: result.isError
            ? { error: fallbackMessage }
            : { result: fallbackMessage },
          actionResult: {
            toolName,
            status: result.isError ? "error" : "ok",
            message: fallbackMessage,
          },
          requiresConfirmation: false,
        };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
            : "MCP tool invocation failed.";
        return {
          toolName,
          detectedIntent: "tool_error",
          llmPayload: {
            error: message,
            code: "INVALID_MCP_TOOL_CALL",
          },
          actionResult: {
            toolName,
            status: "error",
            message,
          },
          requiresConfirmation: false,
        };
      }
    },
    async close() {
      await Promise.allSettled([client.close(), server.close()]);
    },
  };
}
