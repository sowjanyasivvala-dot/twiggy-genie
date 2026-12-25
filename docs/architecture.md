# Twiggy Genie Backend & Database Architecture (Phase 14)

## 1. System Architecture Diagram

```mermaid
flowchart LR
  UI["Next.js 16 App Router UI (/) (/restaurants) (/assistant) (/cart) (/orders/[id])"] --> API["API Route Handlers (/api/*)"]
  MCPExt["External MCP Clients"] --> MCPHttp["HTTP MCP (/api/mcp)"]

  subgraph Backend["Services & Guardrails"]
    API --> Val["Zod Schemas & Session Guards"]
    MCPHttp --> MCPTools["MCP Discovery & Commerce Tools"]
    API --> Agent["Gemini Agent + Deterministic Fallback"]
    Agent --> Guard["Scope, Dietary, Allergen & Grounding Guards"]
    Agent --> MCPTools
    Val --> Services["Restaurant / Dish / Recommendation / Cart / Order Services"]
    MCPTools --> Services
  end

  Services --> Prisma["Prisma ORM (PrismaPg Adapter)"]
  Prisma --> DB["Supabase PostgreSQL (twiggy_genie_v1 Catalog + Operational Tables)"]
```

---

## 2. Database Relationship Diagram (ERD)

```mermaid
erDiagram
  restaurants ||--o{ dishes : "has 25 dishes"
  restaurants ||--o{ order_items : "referenced by"
  dishes ||--o{ cart_items : "in cart"
  dishes ||--o{ order_items : "ordered"
  carts ||--o{ cart_items : "contains"
  orders ||--o{ order_items : "contains"
  orders ||--o{ order_status_history : "audits transitions"
  conversations ||--o{ conversation_messages : "persists turns"
```

### Added Composite Indexes & Tables (Migration `20261225060000_phase14_indexes_and_order_history`)
- `restaurants`: `(is_open, rating)`, `(city, is_open, rating)`, `(cuisine, is_open)`
- `dishes`: `(restaurant_id, rating)`, `(veg_type, jain_friendly, price)`, `(price, rating)`
- `orders`: `(session_id, created_at)`
- `order_status_history`: FK `order_id -> orders.id` (`ON DELETE CASCADE`) + `(order_id, changed_at)` index

---

## 3. REST API Reference

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Checks PostgreSQL connectivity, DB latency, `datasetCompliant` verification, and Gemini config status |
| `/api/restaurants` | `GET` | Paginated search across restaurants with `city`, `cuisine`, `location`, `isOpen`, `priceBand`, `maxPriceBand`, `minRating`, `search`, and `sortBy` (`rating`, `price_band`, `name`) |
| `/api/restaurants/[id]/menu` | `GET` | Restaurant profile and filtered menu (`vegType`, `jainFriendly`, `maxPrice`, `excludeAllergens`, `search`) |
| `/api/dishes` | `GET` | Combined catalog dish search across all restaurants (`query`, `city`, `cuisine`, `vegType`, `jainFriendly`, `maxBudget`, `minRating`, `excludeAllergens`, `isOpenOnly`, `category`, `sortBy`, `page`, `limit`) |
| `/api/recommend` | `POST` | Natural-language craving & constraint recommendation engine returning scored DB dishes and empty-results guidance |
| `/api/cart` | `GET`, `POST`, `PATCH`, `DELETE` | Session cart management with server-side pricing and single-restaurant compatibility enforcement |
| `/api/orders` | `GET`, `POST` | Paginated order history (`sessionId`, `status`) and atomic transactional checkout (`Idempotency-Key`) |
| `/api/orders/[id]` | `GET`, `PATCH` | Order details + `statusHistory` and validated state transitions/cancellation (`confirmed -> preparing \| cancelled`, `preparing -> out_for_delivery \| cancelled`, `out_for_delivery -> delivered`) |
| `/api/agent/chat` | `POST` | Gemini conversational AI with tool calling, persistent conversation history, and optional `fallbackOnUnavailable` deterministic mode |
| `/api/conversations`, `/api/conversations/[id]` | `GET`, `POST`, `DELETE` | Persistent PostgreSQL conversation history management |
| `/api/mcp` | `GET`, `POST` | Stateless HTTP MCP server for catalog discovery & recommendations |

---

## 4. Official Dataset Compliance Report (`twiggy_genie_v1`)

Verified programmatically via `verifyOfficialDatasetCompliance()` ([src/lib/dataset.ts](../src/lib/dataset.ts)):
- **Restaurants:** `120` (zero duplicates, zero missing fields)
- **Dishes:** `3,000` (`25` dishes per restaurant, zero duplicate IDs, zero orphaned dishes)
- **Official Cities (6):** `Bengaluru`, `Chennai`, `Delhi`, `Hyderabad`, `Mumbai`, `Pune`
- **Official Intents:** `40` cases in `data/intents.json` (unchanged)
- **Intent #34 Honesty Note:** `"a dessert under 150"` in `Hyderabad` (`veg`, no `tree_nut`) yields `0` direct matches because `data/dishes.json` contains `0` open Hyderabad dishes `<= ₹150` (lowest is ₹184). Twiggy Genie preserves the dataset verbatim and surfaces verified cross-city dessert alternatives and Hyderabad minimum prices via `noResultsGuidance`.

---

## 5. Non-Destructive Migration Instructions

1. Check migration status:
   ```bash
   npx prisma migrate status --config=prisma7.config.ts
   ```
2. Apply additive pending migrations without resetting catalog rows:
   ```bash
   npx prisma migrate deploy --config=prisma7.config.ts
   npx prisma generate --config=prisma7.config.ts
   ```
3. Run isolated write-heavy tests only with unit mocks (`npm run test`) or an isolated `TEST_DATABASE_URL`, never resetting production Supabase.
