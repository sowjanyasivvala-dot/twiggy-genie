# Twiggy Genie — System Architecture

This document describes the end-to-end architecture, PostgreSQL data model, Gemini agent workflow, Model Context Protocol (MCP) integration, conversational guardrails, and key engineering trade-offs of **Twiggy Genie** (official dataset `twiggy_genie_v1`).

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
  User["Diner Browser (Desktop and Mobile)"] --> UI["Next.js 16 App Router UI"]
  ExtAI["External MCP Clients"] --> MCPHttp["Stateless HTTP MCP (/api/mcp)"]

  subgraph AuthLayer["Authentication and Session Layer"]
    UI --> SupaSSR["Supabase Auth SSR Cookies"]
    SupaSSR --> SessionGuard["Session and Auth Guards (src/lib/auth/session-guard.ts)"]
  end

  subgraph AppCore["Next.js API Handlers and Agent Runtime"]
    UI --> RestAPI["REST API Routes (/api/restaurants, /api/dishes, /api/recommend, /api/cart, /api/orders, /api/agent/chat, /api/conversations, /api/profile)"]
    RestAPI --> SessionGuard
    RestAPI --> Services["Domain Services (Restaurant, Recommendation, Cart, Order, UserProfile)"]
    RestAPI --> Agent["Twiggy Agent Loop (src/agents/twiggy-agent.ts)"]
    Agent --> Guardrails["Guardrails (Scope, Dietary, Allergen, Grounding)"]
    Agent --> Gemini["Gemini Client (gemini-3.5-flash-lite + Retries/Timeout)"]
    Agent --> MCPInMem["In-Memory MCP Client (src/mcp/client.ts)"]
    MCPHttp --> MCPDisc["Discovery MCP Tools (5 Read-Only Tools)"]
    MCPInMem --> MCPComm["Session-Bound MCP Server (9 Commerce Tools)"]
    MCPDisc --> Services
    MCPComm --> Services
  end

  Services --> Prisma["Prisma 7 ORM (@prisma/adapter-pg)"]
  Prisma --> DB["Supabase PostgreSQL (Catalog + Operational Tables)"]
```

---

## 2. Data Model & Database Relationships

The PostgreSQL schema ([`prisma/schema.prisma`](prisma/schema.prisma)) preserves the official hackathon catalog verbatim while storing user profiles, carts, orders, status transitions, and conversation history in operational tables managed across 5 additive migrations:

- `20261224054910_init_catalog` — `restaurants`, `dishes`, `VegType`
- `20261224062000_add_commerce_cart_orders` — `carts`, `cart_items`, `orders`, `order_items`, `OrderStatus`
- `20261224073200_add_persistent_conversations` — `conversations`, `conversation_messages`
- `20261225060000_phase14_indexes_and_order_history` — composite catalog indexes + `order_status_history`
- `20261225101545_add_user_profiles_and_auth_links` — `user_profiles` + nullable `user_id` ownership links

```mermaid
erDiagram
  user_profiles ||--o{ carts : "owns"
  user_profiles ||--o{ orders : "places"
  user_profiles ||--o{ conversations : "owns"
  restaurants ||--o{ dishes : "serves 25 dishes"
  restaurants ||--o{ order_items : "referenced by"
  carts ||--o{ cart_items : "contains"
  dishes ||--o{ cart_items : "added as"
  orders ||--o{ order_items : "snapshots"
  dishes ||--o{ order_items : "ordered as"
  orders ||--o{ order_status_history : "audits transitions"
  conversations ||--o{ conversation_messages : "stores turns"
```

### Core Tables & Integrity Rules

| Model (`@@map`) | Key Fields & Constraints | Relationships & Indexes |
| --- | --- | --- |
| `Restaurant` (`restaurants`) | Official ID (`R001`–`R120`), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` (`1..4`) | Has 25 `Dish` rows; composite indexes on `(city)`, `(cuisine)`, `(is_open, rating)`, `(city, is_open, rating)`, `(cuisine, is_open)` |
| `Dish` (`dishes`) | Official ID (`D0001`–`D3000`), `restaurant_id`, `name`, `veg_type` (`veg \| egg \| nonveg`), `jain_friendly`, `spice_level`, `allergens[]`, `price`, `prep_minutes`, `rating` | `restaurant_id` FK (`ON DELETE CASCADE`); indexes on `(restaurant_id)`, `(veg_type)`, `(restaurant_id, rating)`, `(veg_type, jain_friendly, price)`, `(price, rating)` |
| `UserProfile` (`user_profiles`) | Supabase Auth `id`, unique `email`, `full_name`, optional `phone`, `default_city`, `default_address`, `diet_preference`, `allergen_preferences[]` | Linked (`ON DELETE SET NULL`) to `Cart`, `Order`, and `Conversation` |
| `Cart` / `CartItem` (`carts`, `cart_items`) | `session_id` unique (`usr_<userId>` or guest session), `user_id?`; `CartItem` enforces `@@unique([cart_id, dish_id])` to prevent duplicate rows per dish | Deleting a `Cart` or `Dish` cascades to `CartItem`; server-side single-restaurant compatibility & availability checks enforced in `src/services/cart-service.ts` |
| `Order` / `OrderItem` / `OrderStatusHistory` | `id` (`ORD-...`), `idempotency_key` unique, `status` (`OrderStatus`), snapshot `unit_price`/`line_total`/`dish_name`, `subtotal`, `delivery_fee`, `total`, `estimated_eta_minutes` | `OrderItem` uses `ON DELETE RESTRICT` on `Dish` and `Restaurant`; `OrderStatusHistory` (`ON DELETE CASCADE`) tracks every state transition |
| `Conversation` / `ConversationMessage` | `id`, `session_id`, `user_id?`, `title`, persisted constraints (`diet_preference`, `budget_preference`, `allergen_preferences[]`), `last_recommendations` (JSON), `last_menu`, `last_order_id`, `pending_order_confirmation` | Indexed on `(session_id, updated_at)` and `(user_id, updated_at)`; messages cascade on conversation delete |

---

## 3. Gemini Conversational Agent Workflow

The conversational runtime lives in [`src/agents/twiggy-agent.ts`](src/agents/twiggy-agent.ts) (`runTwiggyAgentTurn`), paired with [`src/agents/gemini-client.ts`](src/agents/gemini-client.ts) and [`src/agents/conversation-memory.ts`](src/agents/conversation-memory.ts):

```mermaid
sequenceDiagram
  participant User as User / UI
  participant API as POST /api/agent/chat
  participant Guard as src/guardrails
  participant Agent as runTwiggyAgentTurn
  participant Gemini as Gemini (gemini-3.5-flash-lite)
  participant MCP as createTwiggyMcpClient
  participant DB as PostgreSQL (Prisma)

  User->>API: sessionId, conversationId, message, profile, confirmOrder
  API->>Agent: Authorize user/session + load Conversation history
  Agent->>Guard: classifyRequestScope + detectAmbiguousFoodRequest
  alt Out-of-scope / prompt-injection / underspecified first turn
    Guard-->>API: Immediate safe refusal or clarifying question
  else Food or commerce domain
    Agent->>Guard: resolveTurnConstraints (lock city, diet, allergens, budget, category)
    Agent->>MCP: Connect session-bound InMemoryTransport client
    Agent->>Gemini: generateContent (up to MAX_TOOL_ITERATIONS=5, retries + timeout)
    loop FunctionCall responses
      Gemini-->>Agent: Tool call (e.g. recommend_dishes, add_to_cart, place_order)
      Agent->>MCP: callTool(name, args)
      MCP->>DB: Execute schema-validated service with hard constraints
      DB-->>MCP: Grounded DB records / actionResult
      MCP-->>Agent: ToolExecutionOutcome JSON
      Agent->>Gemini: Send tool result
    end
    Gemini-->>Agent: Draft assistant text
    Agent->>Guard: verifyAgentResponseGrounding (prices, no unconfirmed order claim, no secrets)
    Agent->>DB: Persist user + assistant turns and preferences
    Agent-->>API: Grounded AgentChatResponse
  end
```

### Resilience & Fallback Behavior (`src/agents/gemini-client.ts`)
- **Timeouts & Retry Bounds:** Defaults to `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_TIMEOUT_MS=25000`, `GEMINI_MAX_RETRIES=2`, `DEFAULT_GEMINI_RETRY_DEADLINE_MS=45000`, and `DEFAULT_GEMINI_MAX_DELAY_MS=16000`.
- **Transient Error Handling:** Retries HTTP `429`, eligible `5xx` responses, and transient network failures with exponential backoff + jitter while honoring `Retry-After` headers. Permanent errors (invalid API key, invalid arguments) fail fast without retry.
- **No Duplicate Mutations on Retry:** Retries apply strictly to Gemini `generateContent` HTTP calls; cart additions (`cart_items` unique `[cart_id, dish_id]`) and orders (`idempotency_key`) are separately protected in the backend.
- **Deterministic Fallback:** When `GEMINI_API_KEY` is unconfigured or Gemini times out with `fallbackOnUnavailable` enabled, [`src/agents/twiggy-agent.ts`](src/agents/twiggy-agent.ts) falls back deterministically to intent parsing + MCP tool execution + grounded message synthesis.

---

## 4. Model Context Protocol (MCP) Integration

Twiggy Genie uses the official `@modelcontextprotocol/sdk` and splits MCP tools cleanly between **public stateless HTTP discovery** and **session-bound authenticated commerce**:

### A. Public Stateless HTTP MCP Endpoint (`/api/mcp`)
Implemented across [`src/app/api/mcp/route.ts`](src/app/api/mcp/route.ts), [`src/mcp/http-handler.ts`](src/mcp/http-handler.ts) (`WebStandardStreamableHTTPServerTransport`), [`src/mcp/server.ts`](src/mcp/server.ts) (`createDiscoveryMcpServer`), [`src/mcp/schemas/discovery.ts`](src/mcp/schemas/discovery.ts), and [`src/mcp/tools/discovery-tools.ts`](src/mcp/tools/discovery-tools.ts):

- **`GET /api/mcp`**: Returns JSON discovery metadata (`server: "twiggy-genie-discovery-mcp"`, `version: "0.2.0"`, `transport: "streamable-http"`, and registered tool names).
- **`POST /api/mcp`**: Handles MCP Streamable HTTP JSON-RPC (`initialize`, `tools/list`, `tools/call`) with `enableJsonResponse: true`.
- **`DELETE /api/mcp` / SSE `GET`**: Returns `405 Method Not Allowed` because the endpoint is stateless.

**Exact Registered HTTP Tools (5):**
1. `search_restaurants` — Filter by `city`, `cuisine`, `location`, `maxBudget`, `priceBand`, `minRating`, `isOpen`, `search`, `limit`.
2. `get_restaurant_details` — Retrieve sanitized restaurant profile and optional menu by `restaurantId`.
3. `search_dishes` — Filter dishes by `query`, `name`, `cuisine`, `category`, `vegType`, `jainFriendly`, `maxPrice`, `minRating`, `excludeAllergens`, `city`, `isOpenOnly`, `sortBy`, `limit`.
4. `recommend_restaurants` — Ranked restaurants paired with matching open-restaurant dishes.
5. `get_menu` — Filtered restaurant menu for a `restaurantId` (supports canonical `get_menu` checks such as `R001`).

### B. Session-Bound Commerce MCP Server (`stdio` & Agent In-Memory Client)
Implemented in [`src/mcp/server.ts`](src/mcp/server.ts) (`createTwiggyMcpServer`), [`src/mcp/stdio.ts`](src/mcp/stdio.ts), [`src/mcp/client.ts`](src/mcp/client.ts), and [`src/mcp/tools/register-commerce-tools.ts`](src/mcp/tools/register-commerce-tools.ts):

**Exact Registered Commerce Tools (9):**
1. `search_restaurants`
2. `get_restaurant_menu`
3. `recommend_dishes`
4. `get_cart`
5. `add_to_cart`
6. `update_cart_quantity`
7. `remove_from_cart`
8. `place_order`
9. `get_order_status`

### C. Alignment with the Official Hackathon Brief (`data/README.md`)
- `data/README.md` notes automated checks referencing `get_menu` (e.g., on `R001`) and `add_to_cart` (e.g., on `D0001`).
- **Both tools exist with their exact canonical names and reuse shared Prisma services (`restaurant-service.ts`, `recommendation-engine.ts`, `cart-service.ts`, `order-service.ts`)**: `get_menu` runs directly on HTTP `/api/mcp`, while `add_to_cart` (along with cart/order management) runs inside the session-bound MCP server (`npm run mcp:start` and Gemini's in-process `createTwiggyMcpClient`) and authenticated REST APIs (`/api/cart`, `/api/orders`).
- Separating unauthenticated read-only discovery (`/api/mcp`) from session-authenticated commerce tools prevents external unauthenticated HTTP callers from mutating user carts or reading private conversations.

---

## 5. Conversational Safety & Guardrails

Implemented in [`src/guardrails/`](src/guardrails/index.ts) and [`src/agents/system-prompt.ts`](src/agents/system-prompt.ts):

1. **Pre-LLM Domain & Security Filter (`intent-guard.ts`):**
   - `classifyRequestScope` rejects prompt-extraction/system-override attempts (`safety_refusal`) and unrelated non-food queries (`out_of_scope`) before calling Gemini.
   - `detectAmbiguousFoodRequest` asks targeted clarifying questions on underspecified cold turns (e.g., `"something nice"`, `"food"`).
2. **Untrusted Data Sanitization (`system-prompt.ts`):**
   - Sanitizes catalog `restaurant.description` strings before feeding them to the LLM or returning MCP discovery payloads, neutralizing prompt injections embedded in restaurant descriptions (as warned in `data/README.md`).
3. **Hard Constraint Locking & Dietary/Allergen Safety (`dietary-safety.ts`):**
   - `resolveTurnConstraints` persists and locks active `city`, `diet` (`veg` / `egg` / `nonveg` / `jain`), `allergens[]`, `maxBudget`, and food category/meal type across multi-turn follow-ups until the user gives explicit relaxation approval (`detectConstraintChangeApproval`).
   - `filterAndValidateRecommendations` and `verifyDishSafety` enforce hard constraints deterministically in TypeScript—never relaxing budgets or substituting non-matching categories silently.
   - `checkAllergenConflicts` flags contradictory dish requests against declared user allergies (e.g., asking for prawns with a `shellfish` exclusion).
4. **Two-Step Order Confirmation & Grounding (`response-guard.ts`):**
   - `place_order` requires an itemized backend-priced preview (`requiresConfirmation: true`) followed by explicit confirmation before committing an atomic order transaction.
   - `verifyAgentResponseGrounding` prevents fabricated order confirmations/IDs (`ORD-...`), enforces server-verified totals, redacts credentials/connection strings, and prevents hallucinated dish prices when recommendations are empty.

---

## 6. Key Design Trade-Offs

| Decision | Choice Made | Trade-Off / Rationale |
| --- | --- | --- |
| **MCP Endpoint Split** | Public stateless HTTP (`/api/mcp`, 5 discovery tools) + Session-bound `stdio`/in-memory MCP (9 commerce tools) | Keeps public MCP integration frictionless for external clients without exposing user carts, orders, or conversations to unauthenticated HTTP callers. |
| **Authentication Scope** | Guests can browse homepage/restaurants; menus, cart, and checkout require Supabase Auth (`requireAuthenticatedUser`) | Satisfies Phase 18 security requirements with seamless `?next=` login redirect, at the cost of requiring login before direct unauthenticated `/api/restaurants/[id]/menu` or cart calls. |
| **Deterministic Guardrails vs Prompt-Only AI** | Enforce budget, diet, allergen, and category filters deterministically in TypeScript (`src/guardrails/`, `recommendation-engine.ts`) | Eliminates LLM price/diet hallucinations; causes strict empty results on catalog gaps such as official intents `#20` and `#34` (`38/40` / `95%`), which we report transparently via `noResultsGuidance`. |
| **Mocked vs Live Evaluation Infrastructure** | Isolated in-memory official catalog adapter (`createOfficialCatalogPrisma`) + mocked `evaluations/intents.json` + optional `--live` Gemini mode | Makes CI fast, zero-cost, and safe for Supabase (`0` writes to production catalog), while still allowing repeatable live verification (`npm run eval:official -- --live`). |
| **Simulated Fulfillment** | Synthetic `confirmed` → `preparing` → `out_for_delivery` → `delivered` status history and `prep_minutes` + coordinate ETA | Demonstrates atomic order lifecycle, idempotency, and tracking UI cleanly for the hackathon without real payment gateway keys or courier APIs. |
