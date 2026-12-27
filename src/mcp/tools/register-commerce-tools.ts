import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AnySchema } from "@modelcontextprotocol/sdk/server/zod-compat.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  executeAgentTool,
  type AgentPrismaClient,
  type ToolExecutionOutcome,
} from "@/agents/agent-tools";
import type { ConversationMemoryStore } from "@/agents/conversation-memory";
import { redactSensitiveOutput } from "@/agents/system-prompt";
import {
  AddToCartArgsSchema,
  GetCartArgsSchema,
  GetOrderStatusArgsSchema,
  GetRestaurantMenuArgsSchema,
  PlaceOrderArgsSchema,
  RecommendDishesArgsSchema,
  RemoveFromCartArgsSchema,
  SearchRestaurantsArgsSchema,
  UpdateCartQuantityArgsSchema,
  type AgentToolName,
} from "@/schemas/agent";
import type { RecommendRequest } from "@/schemas/recommendation";

export interface McpTurnContext {
  userMessage: string;
  userId?: string | null;
  requireAuthForProtectedActions?: boolean;
  confirmOrderFlag?: boolean;
  isDirectMcpCall: boolean;
  userProfile?: RecommendRequest["profile"];
}

export interface RegisterToolsOptions {
  sessionId: string;
  prisma: AgentPrismaClient;
  memoryStore: ConversationMemoryStore;
  getTurnContext?: () => McpTurnContext;
}

interface McpToolSpec {
  name: AgentToolName;
  title: string;
  description: string;
  inputSchema: AnySchema;
}

export const MCP_COMMERCE_TOOL_SPECS: readonly McpToolSpec[] = [
  {
    name: "search_restaurants",
    title: "Search Restaurants",
    description:
      "Search and list restaurants by city, cuisine, open status, price band, or name.",
    inputSchema: SearchRestaurantsArgsSchema,
  },
  {
    name: "get_restaurant_menu",
    title: "Get Restaurant Menu",
    description:
      "Retrieve a restaurant's profile and menu dishes filtered by diet, max price, allergens, or dish name.",
    inputSchema: GetRestaurantMenuArgsSchema,
  },
  {
    name: "recommend_dishes",
    title: "Recommend Dishes",
    description:
      "Find and rank open-restaurant dishes matching cravings, dietary rules, allergens, spice level, city, and budget.",
    inputSchema: RecommendDishesArgsSchema,
  },
  {
    name: "get_cart",
    title: "Get Cart",
    description:
      "Retrieve the authorized session's shopping cart and backend-calculated subtotal and total.",
    inputSchema: GetCartArgsSchema,
  },
  {
    name: "add_to_cart",
    title: "Add to Cart",
    description:
      "Add a dish to the authorized session's cart by dishId, 1-based itemIndex, or dishName.",
    inputSchema: AddToCartArgsSchema,
  },
  {
    name: "update_cart_quantity",
    title: "Update Cart Quantity",
    description:
      "Update the quantity of a dish in the authorized session's cart (0 removes the dish).",
    inputSchema: UpdateCartQuantityArgsSchema,
  },
  {
    name: "remove_from_cart",
    title: "Remove from Cart",
    description:
      "Remove a specific dish from the authorized session's cart or clear the cart when removeAll is true.",
    inputSchema: RemoveFromCartArgsSchema,
  },
  {
    name: "place_order",
    title: "Place Order",
    description:
      "Preview or place an order from the authorized session's cart. Requires explicit confirmation after preview.",
    inputSchema: PlaceOrderArgsSchema,
  },
  {
    name: "get_order_status",
    title: "Get Order Status",
    description:
      "Retrieve the status and details of an order belonging to the authorized session.",
    inputSchema: GetOrderStatusArgsSchema,
  },
] as const;

function toMcpCallToolResult(outcome: ToolExecutionOutcome): CallToolResult {
  const isError =
    outcome.actionResult.status === "error" ||
    outcome.actionResult.status === "rejected";

  return {
    isError,
    content: [
      {
        type: "text",
        text: JSON.stringify(outcome),
      },
    ],
  };
}

/**
 * Registers all Twiggy Genie commerce and recommendation tools on an McpServer,
 * bound strictly to the authorized sessionId.
 */
export function registerTwiggyCommerceTools(
  server: McpServer,
  options: RegisterToolsOptions
): void {
  for (const spec of MCP_COMMERCE_TOOL_SPECS) {
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
      },
      async (args: unknown): Promise<CallToolResult> => {
        const session = options.memoryStore.getOrCreate(options.sessionId);
        const turnContext = options.getTurnContext?.() ?? {
          userMessage: "",
          isDirectMcpCall: true,
        };

        try {
          const outcome = await executeAgentTool(spec.name, args, {
            prisma: options.prisma,
            session,
            userMessage: turnContext.userMessage,
            userId: turnContext.userId,
            requireAuthForProtectedActions:
              turnContext.requireAuthForProtectedActions,
            confirmOrderFlag: turnContext.confirmOrderFlag,
            isDirectMcpCall: turnContext.isDirectMcpCall,
            userProfile: turnContext.userProfile,
          });
          return toMcpCallToolResult(outcome);
        } catch (error) {
          const safeError =
            error instanceof Error
              ? redactSensitiveOutput(
                  error.message.replace(/:\/\/[^@]+@/g, "://***@")
                )
              : "Unknown error";
          console.error(`MCP tool "${spec.name}" error:`, safeError);

          const errorOutcome: ToolExecutionOutcome = {
            toolName: spec.name,
            detectedIntent: "tool_error",
            llmPayload: {
              error: "Service temporarily unavailable. Please try again shortly.",
              code: "INTERNAL_ERROR",
            },
            actionResult: {
              toolName: spec.name,
              status: "error",
              message:
                "Service temporarily unavailable. Please try again shortly.",
            },
            requiresConfirmation: false,
          };
          return toMcpCallToolResult(errorOutcome);
        }
      }
    );
  }
}
