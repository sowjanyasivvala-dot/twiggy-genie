import type {
  CartSummary,
  OrderView,
  RestaurantMenuResponse,
  RestaurantSummary,
} from "@/types/commerce";
import type { RecommendationItem } from "@/types/recommendation";

export type AgentActionStatus =
  | "ok"
  | "needs_confirmation"
  | "rejected"
  | "error";

export interface AgentOrderPreviewItem {
  dishId: string;
  dishName: string;
  restaurantName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface AgentOrderPreview {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: "INR";
  items: AgentOrderPreviewItem[];
}

export interface AgentActionResult {
  toolName: string;
  status: AgentActionStatus;
  cart?: CartSummary;
  order?: OrderView;
  orderPreview?: AgentOrderPreview;
  restaurants?: RestaurantSummary[];
  menu?: RestaurantMenuResponse;
  message?: string;
}

export interface AgentErrorInfo {
  code: string;
  message: string;
}

export interface AgentChatResponse {
  sessionId: string;
  conversationId?: string;
  assistantMessage: string;
  detectedIntent: string;
  recommendations: RecommendationItem[];
  requestedAction: string | null;
  actionResult: AgentActionResult | null;
  requiresConfirmation: boolean;
  error: AgentErrorInfo | null;
}

export interface ConversationMessageView {
  id: string;
  role: "user" | "assistant";
  content: string;
  metadata: {
    detectedIntent?: string;
    requestedAction?: string | null;
    recommendations?: RecommendationItem[];
    actionResult?: AgentActionResult | null;
    requiresConfirmation?: boolean;
    error?: AgentErrorInfo | null;
  } | null;
  createdAt: string;
}

export interface ConversationSummaryView {
  id: string;
  sessionId: string;
  title: string;
  dietPreference: string | null;
  budgetPreference: number | null;
  allergenPreferences: string[];
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetailView extends ConversationSummaryView {
  messages: ConversationMessageView[];
}
