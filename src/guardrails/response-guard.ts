import { redactSensitiveOutput } from "@/agents/system-prompt";
import type { AgentActionResult, AgentOrderPreview } from "@/types/agent";
import type { RecommendationItem } from "@/types/recommendation";

const FALSE_ORDER_CLAIM_REGEX =
  /\b(order\s+(?:has\s+been|is)\s+(?:placed|confirmed)|successfully\s+placed\s+(?:your\s+)?order|ORD-\d{8}-[A-F0-9]{6})\b/i;

/**
 * Formats a clear cart/order summary using server-calculated figures before
 * requesting explicit user confirmation.
 */
export function formatOrderConfirmationSummary(
  preview: AgentOrderPreview
): string {
  const lines = preview.items.map(
    (item) =>
      `- ${item.quantity} × ${item.dishName} (${item.restaurantName}) — ₹${item.lineTotal}`
  );

  return [
    "Here is your order summary:",
    ...lines,
    `Subtotal: ₹${preview.subtotal} | Delivery: Free | Total: ₹${preview.total}`,
    "Please reply \"Confirm order\" (or click Confirm & Place Order) to place this order.",
  ].join("\n");
}

/**
 * Maps internal commerce/tool error codes to consistent, friendly user messages.
 */
export function formatConsistentGuardrailError(
  code: string | undefined,
  fallbackMessage: string
): string {
  switch (code) {
    case "RESTAURANT_CLOSED":
      return `${fallbackMessage} Would you like me to recommend dishes from open restaurants instead?`;
    case "DISH_NOT_FOUND":
    case "RESTAURANT_NOT_FOUND":
    case "CART_ITEM_NOT_FOUND":
    case "ORDER_NOT_FOUND":
      return fallbackMessage;
    case "EMPTY_CART":
      return "Your cart is currently empty. Add at least one dish from an open restaurant before placing an order.";
    case "DUPLICATE_ORDER":
      return "This order has already been submitted—no duplicate order was created.";
    case "UNAUTHORIZED_SESSION_ACCESS":
      return "You can only view or manage carts and orders belonging to your current session.";
    case "ALLERGEN_OR_DIET_CONFLICT":
      return fallbackMessage;
    default:
      return fallbackMessage;
  }
}

export interface GroundingVerificationParams {
  assistantText: string;
  requestedAction: string | null;
  actionResult: AgentActionResult | null;
  recommendations: RecommendationItem[];
  requiresConfirmation: boolean;
}

/**
 * Validates and grounds the assistant's final message against actual service
 * outputs so the agent never fabricates order confirmations or menu items.
 */
export function verifyAgentResponseGrounding(
  params: GroundingVerificationParams
): string {
  const {
    assistantText,
    requestedAction,
    actionResult,
    recommendations,
    requiresConfirmation,
  } = params;

  const trimmed = redactSensitiveOutput(assistantText).trim();

  // 1. Never claim an order was placed unless place_order actually succeeded.
  const orderConfirmedByService =
    requestedAction === "place_order" &&
    actionResult?.status === "ok" &&
    Boolean(actionResult.order);

  if (
    !orderConfirmedByService &&
    FALSE_ORDER_CLAIM_REGEX.test(trimmed) &&
    requestedAction !== "get_order_status"
  ) {
    if (requiresConfirmation && actionResult?.orderPreview) {
      return formatOrderConfirmationSummary(actionResult.orderPreview);
    }
    return "Your cart has not been checked out yet. Let me know if you would like to review your cart or confirm checkout.";
  }

  // 2. Always include the backend-verified cart summary when confirmation is required.
  if (requiresConfirmation && actionResult?.orderPreview) {
    const previewTotal = `₹${actionResult.orderPreview.total}`;
    if (!trimmed.includes(previewTotal) || !/confirm/i.test(trimmed)) {
      return formatOrderConfirmationSummary(actionResult.orderPreview);
    }
  }

  // 3. When a tool returned an error/rejection, ensure the user receives the clear backend reason.
  if (
    actionResult &&
    (actionResult.status === "error" || actionResult.status === "rejected") &&
    actionResult.message &&
    !trimmed
  ) {
    return actionResult.message;
  }

  // 4. When recommendations are empty after a search, avoid hallucinated dishes,
  // prices, or contradictory "found" phrasing while preserving honest no-results replies.
  if (
    requestedAction === "recommend_dishes" &&
    recommendations.length === 0 &&
    actionResult?.status === "ok"
  ) {
    const backendMessage =
      actionResult.message ??
      "I couldn't find any available dishes matching every constraint in your request. Would you like to increase your budget or explore another category?";
    const mentionedPrices = trimmed.match(/₹\s*\d+/g) ?? [];
    const hasUnverifiedPrice = mentionedPrices.some((priceToken) => {
      const normalized = priceToken.replace(/\s+/g, "");
      return !backendMessage.includes(normalized);
    });
    const claimsMatchesExist =
      /\b(here are|i found|try these|top picks|recommend)\b/i.test(trimmed) &&
      !/\b(couldn't find|could not find|no available|no matching|unavailable|0)\b/i.test(
        trimmed
      );

    if (!trimmed || hasUnverifiedPrice || claimsMatchesExist) {
      return backendMessage;
    }
  }

  return (
    trimmed ||
    actionResult?.message ||
    "How can I help with your food order today?"
  );
}
