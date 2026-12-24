# Twiggy Genie Conversational Guardrails

Twiggy Genie enforces deterministic backend and conversational guardrails in `src/guardrails/` so the Gemini AI agent never invents dishes, overrides database pricing, leaks credentials, or places unconfirmed orders.

## Modules

- **`src/guardrails/intent-guard.ts`**
  - `classifyRequestScope`: Distinguishes food-ordering domain requests and conversational follow-ups from security probes (`safety_refusal`) and non-food requests (`out_of_scope`, e.g., weather, general coding).
  - `detectAmbiguousFoodRequest`: Detects underspecified first-turn prompts (such as `"something nice"` or `"food"`) and prompts the user with a clarifying question before querying or calling Gemini.
- **`src/guardrails/dietary-safety.ts`**
  - `checkAllergenConflicts`: Detects when a user's query references an ingredient matching their declared allergen exclusions (e.g., `"prawn"` with `shellfish` allergy) and surfaces an explicit safety notice while returning safe alternatives.
  - `verifyDishSafety`: Validates individual dishes against `veg`, `egg`, `nonveg`, `jain`, `allergens`, and `maxBudget` constraints before adding them to the cart when a user profile is active.
- **`src/guardrails/response-guard.ts`**
  - `formatOrderConfirmationSummary`: Formats an itemized, server-calculated cart summary before asking for order confirmation.
  - `formatConsistentGuardrailError`: Normalizes internal commerce errors (`RESTAURANT_CLOSED`, `EMPTY_CART`, `DUPLICATE_ORDER`, `UNAUTHORIZED_SESSION_ACCESS`, etc.) into clear conversational messages.
  - `verifyAgentResponseGrounding`: Redacts sensitive strings, blocks fabricated order IDs/confirmations unless `place_order` actually succeeded, enforces grounded confirmation summaries when `requiresConfirmation` is `true`, and prevents fabricated prices when recommendations are empty.

## Integration Points

- **Pre-LLM Gate (`src/agents/twiggy-agent.ts`):** Runs `classifyRequestScope` and `detectAmbiguousFoodRequest` before invoking Gemini.
- **Tool Execution (`src/agents/agent-tools.ts`):** Applies `checkAllergenConflicts`, `verifyDishSafety`, `formatOrderConfirmationSummary`, and `formatConsistentGuardrailError` inside the MCP-backed tool handlers.
- **Post-LLM Grounding (`src/agents/twiggy-agent.ts`):** Verifies the final assistant response via `verifyAgentResponseGrounding` prior to persisting conversation memory or returning JSON.

## Limitations

- Scope and ambiguity classification uses deterministic regex/rule matching rather than a separate classifier model, so unusual food slang without recognizable food or commerce keywords on a cold turn may trigger the clarifying prompt.
- Dietary profile checks on `add_to_cart` run when `profile` is provided in the chat request; requests without a profile rely on natural-language query extraction and explicit tool arguments.
