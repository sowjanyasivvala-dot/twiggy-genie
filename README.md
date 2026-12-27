# Twiggy Genie

### Your cravings. Your rules. One conversation.

An AI-powered conversational food ordering platform built for the **India AI Open (Round 2 — AI Engineer)** hackathon using Next.js 16, TypeScript, Tailwind CSS, Google Gemini (`@google/genai`), Model Context Protocol (`@modelcontextprotocol/sdk`), Prisma 7 ORM, Supabase PostgreSQL, and Supabase Auth.

---

## Website Preview

Live deployed application: [https://twiggy-genie-41uw.vercel.app](https://twiggy-genie-41uw.vercel.app)

![Twiggy Genie Live Homepage](docs/images/homepage.png)

---

## 1. Project Overview

Twiggy Genie lets diners discover restaurants, inspect menus, enforce strict dietary/allergen/budget constraints, manage carts, and place human-confirmed orders through either a responsive storefront UI or natural-language chat with **Genie**.

Every dish, price, availability window, and cart/order calculation is backed directly by the official `twiggy_genie_v1` catalog in PostgreSQL—the LLM is never allowed to invent restaurants, override server-side prices, bypass allergen exclusions, or place orders without explicit human confirmation.

Detailed system diagrams, Prisma schema relationships, agent flow, MCP tool mapping, guardrails, and architectural trade-offs are documented in [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 2. Features Implemented

- **Official Catalog Storefront (`twiggy_genie_v1`):** Browse **120** restaurants and **3,000** dishes (**25** dishes per restaurant) across **6** Indian cities (**Bengaluru**, **Chennai**, **Delhi**, **Hyderabad**, **Mumbai**, **Pune**) with distinct city-themed and dish-matched SVG/raster imagery (`public/images/catalog/` and `src/lib/food-media.ts`).
- **Supabase Auth & Account Management:** Sign up (`/signup`), log in (`/login`), email callback (`/auth/callback`), forgot/reset password (`/forgot-password`, `/reset-password`), profile management (`/profile`), responsive user menu, guest-session claiming (`/api/auth/claim-guest`), and auth-protected restaurant menus, carts, and orders with post-login return redirects.
- **Deterministic Recommendation & Search Engine:** Multi-filter search (`GET /api/restaurants`, `GET /api/dishes`, `POST /api/recommend`) supporting city, cuisine, meal category, veg/egg/non-veg, Jain-friendly filtering, spice level, minimum rating, open status, allergen exclusions, budget caps, and honest empty-results guidance (`noResultsGuidance`).
- **Server-Verified Cart & Simulated Orders:** Single-restaurant cart enforcement, duplicate item consolidation, database-only price/subtotal calculation, atomic Prisma transactions for order creation, `Idempotency-Key` duplicate prevention, `OrderStatusHistory` audit logs, simulated delivery ETA, and status tracking (`/orders`, `/orders/[id]`).
- **Gemini Conversational AI & Persistent History (`/assistant`):** Multi-turn chat (`POST /api/agent/chat`) using `@google/genai` (default `gemini-3.5-flash-lite`), bounded transient retries with `Retry-After` jitter, PostgreSQL-backed conversation persistence (`/api/conversations`), conversation sidebar/history restoration, and deterministic fallback when Gemini is unavailable.
- **Dual MCP Integration (`@modelcontextprotocol/sdk`):**
  - Stateless HTTP Streamable MCP endpoint at `/api/mcp` for external AI clients (`search_restaurants`, `get_restaurant_details`, `search_dishes`, `recommend_restaurants`, `get_menu`).
  - Session-bound local `stdio` (`npm run mcp:start`) and in-process MCP client (`createTwiggyMcpClient`) exposing `9` validated commerce & recommendation tools including `add_to_cart` and `place_order`.
- **Conversational Guardrails & Prompt-Injection Defense (`src/guardrails/`):** Scope enforcement, ambiguous-request clarification, hard dietary/allergen/budget constraint locking across turns, restaurant description sanitization (`data/README.md` adversarial test protection), and response grounding verification.

---

## 3. Architecture Summary

```text
Browser UI (Next.js App Router) ──▶ Route Handlers (/api/*) ──▶ Services & Guardrails ──▶ Prisma 7 ──▶ Supabase PostgreSQL
External AI Clients              ──▶ HTTP MCP (/api/mcp)      ──┘                         ▲
Gemini Agent (gemini-3.5-flash-lite) ──▶ In-Process MCP Client (9 session-bound tools) ───┘
```

- **Frontend routes:** `/`, `/restaurants`, `/restaurants/[id]` (auth-gated), `/assistant`, `/cart` (auth-gated), `/orders` (auth-gated), `/orders/[id]` (auth-gated), `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/profile`, `/auth/callback`.
- **Backend documentation:** See [`ARCHITECTURE.md`](ARCHITECTURE.md), [`docs/architecture.md`](docs/architecture.md), [`docs/mcp.md`](docs/mcp.md), [`docs/guardrails.md`](docs/guardrails.md), [`docs/frontend.md`](docs/frontend.md), [`docs/evaluation.md`](docs/evaluation.md), and [`docs/deployment.md`](docs/deployment.md).

---

## 4. MCP Endpoints & Official Brief Tool Mapping

| Transport / Endpoint | Server Factory | Registered Exact Tool Names | Access & Scope |
| --- | --- | --- | --- |
| **HTTP Streamable:** `GET /api/mcp` (discovery metadata), `POST /api/mcp` (JSON-RPC) | `createDiscoveryMcpServer` (`src/mcp/server.ts`) | `search_restaurants`, `get_restaurant_details`, `search_dishes`, `recommend_restaurants`, `get_menu` | Stateless public read/discovery; never exposes credentials, carts, or private conversations |
| **Stdio & In-Process MCP:** `npm run mcp:start` (`src/mcp/stdio.ts`) & `createTwiggyMcpClient` (`src/mcp/client.ts`) | `createTwiggyMcpServer` (`src/mcp/server.ts`) | `search_restaurants`, `get_restaurant_menu`, `recommend_dishes`, `get_cart`, `add_to_cart`, `update_cart_quantity`, `remove_from_cart`, `place_order`, `get_order_status` | Session-bound (`sessionId` + optional `userId`) with Zod validation, backend pricing, and explicit `place_order` confirmation |

**Notes against `data/README.md`:**
- The brief highlights canonical ID checks such as `get_menu` on `R001` and `add_to_cart` on `D0001`.
- `get_menu` (with optional dietary/allergen/price filters) is exposed directly on HTTP `/api/mcp`, while `get_restaurant_menu` and `add_to_cart` (plus full cart/order mutations) are exposed on the session-bound MCP server (`src/mcp/stdio.ts` and the Gemini agent's `createTwiggyMcpClient`) and authenticated REST APIs (`/api/restaurants/[id]/menu`, `/api/cart`, `/api/orders`).
- Public HTTP `/api/mcp` intentionally omits unauthenticated cart and order mutation tools to prevent anonymous cross-session mutations.

---

## 5. Local Setup Instructions

### Prerequisites
- Node.js 20+ and npm
- Supabase PostgreSQL database (`DATABASE_URL` and `DIRECT_URL`)
- Google Gemini API key (`GEMINI_API_KEY`) for live AI chat and live evaluations
- Supabase project URL and anon key (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) for authentication

### Installation & Database Initialization
1. Install dependencies (automatically runs `prisma generate`):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and populate values locally (**never commit `.env`**):
   ```bash
   cp .env.example .env
   ```
3. Verify Prisma migrations and catalog seeding (non-destructive; production DB is already seeded with 120 restaurants and 3,000 dishes):
   ```bash
   npx prisma migrate status --config=prisma7.config.ts
   ```
   *(For a brand-new empty database only: `npx prisma migrate deploy --config=prisma7.config.ts && npm run db:seed`.)*
4. Start the local server:
   ```bash
   npm run dev
   ```
   Or build and run in production mode:
   ```bash
   npm run build
   npm run start
   ```
5. Optional standalone `stdio` MCP server:
   ```bash
   npm run mcp:start
   ```

---

## 6. Environment Variable Names

`.env.example` contains placeholder keys and safe non-secret defaults only (`DATABASE_URL=`, `DIRECT_URL=`, `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=`, `GEMINI_API_KEY=`, `MCP_SESSION_ID=` are all blank placeholders).

| Variable Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection URL used by Prisma (`PrismaPg`) at runtime |
| `DIRECT_URL` | Yes (migrations) | Direct PostgreSQL URL used by `prisma7.config.ts` for schema migrations |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes (Auth) | Root Supabase project URL (no `/rest/v1` suffix) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes (Auth) | Public Supabase anon/publishable key for SSR & browser Auth clients |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only Supabase admin key (never exposed to browser) |
| `GEMINI_API_KEY` | Yes (live AI) | Server-only Google Gemini API key for `/api/agent/chat` and `--live` evals |
| `GEMINI_MODEL` | Optional | Gemini model identifier (default: `gemini-3.5-flash-lite`) |
| `GEMINI_TIMEOUT_MS` | Optional | Per-request timeout in ms (default: `25000`, max `60000`) |
| `GEMINI_MAX_RETRIES` | Optional | Bounded transient retry attempts (default: `2`, max `4`) |
| `MCP_SESSION_ID` | Optional | Fixed session ID when running `npm run mcp:start` via stdio |
| `TEST_DATABASE_URL` | Optional (tests) | Separate non-production DB URL to enable the idempotent re-seeding test |

---

## 7. Test & Evaluation Commands

```bash
# Code quality & types
npm run lint
npx next typegen && npx tsc --noEmit

# Unit & component integration tests (Vitest)
npm run test

# Browser end-to-end tests against compiled production server (Playwright)
npm run build
npm run test:e2e

# Conversational & guardrail evaluations (mocked Gemini mode — offline safe)
npm run eval

# Official 40-intent hackathon dataset evaluation (deterministic mode — no LLM call)
npm run eval:official

# Official 40-intent evaluation against live Gemini API (requires GEMINI_API_KEY)
npm run eval:official -- --live

# Verify Prisma migration state & dataset integrity
npx prisma migrate status --config=prisma7.config.ts
```

---

## 8. Observed Verification Results (Mocked vs Live)

All checks below were run on branch `main` (commit `4d1c2ce`) without modifying `data/restaurants.json`, `data/dishes.json`, or `data/intents.json`:

| Check | Mode / Scope | Result | Notes |
| --- | --- | --- | --- |
| `npm run lint` | Static (ESLint) | **PASS** | `0` errors |
| `npx next typegen && npx tsc --noEmit` | Static (TypeScript) | **PASS** | `0` errors |
| `npm run test` (Vitest v5.1.2) | Mocked services & UI tests | **PASS** | `15 passed (15)` files; `93 passed \| 1 skipped (94)` (`TEST_DATABASE_URL` seed test intentionally skipped when unset to protect production DB) |
| `npm run eval` | **Mocked Gemini** (`evaluations/intents.json`) | **PASS** | **57/57 passed (100%)**, `total=126ms`, `avg=2ms` across 16 conversational/guardrail categories |
| `npm run eval:official` | **Deterministic** (`data/intents.json`, full 3,000-dish in-memory catalog) | **38/40 (95%)** | `total=84ms`, `avg=2ms`. Only `#20` and `#34` fail strict dish-count assertions due to genuine catalog scarcity (see Section 10) |
| `npm run eval:official -- --live` | **Live Gemini** (`gemini-3.5-flash-lite` against real Gemini API) | **38/40 (95%)** | `total=174392ms`, `avg=4360ms`. Matches deterministic baseline (`#20` and `#34` return `0` matches); transient HTTP `429` rate limits recovered via `gemini_transient_retry` |
| `npm run test:e2e` (Playwright) | **Live local production server** (`next start` + live Supabase DB) | **PASS (5/5)** | `26.7s` — verifies guest restaurant/city browsing, auth redirects on menus/cart/orders, mobile responsiveness, chat persistence/delete, `/api/health`, `/api/mcp`, and auth pages |
| `npm run build` | Production build (Next.js 16.5.3 Turbopack) | **PASS** | Compiled and generated `27/27` app routes |
| Database & dataset check | **Live Supabase PostgreSQL** (`handleHealthCheck`) | **PASS** | HTTP `200`, `120` restaurants (`20` per city across 6 cities), `3,000` dishes (`25` per restaurant), `5` Prisma migrations up to date |
| Hosted Vercel production URL | Remote cloud verification | **NOT VERIFIED** | Neither Vercel CLI nor a deployed `.vercel.app` URL is accessible from this local workspace (`0` GitHub Deployments recorded) |

---

## 9. Feature Completion Status

| Hackathon Milestone / Area | Status | Details |
| --- | --- | --- |
| Official Dataset (`twiggy_genie_v1`) | **Complete** | 120 restaurants, 3,000 dishes, 6 cities, 40 intents untouched |
| PostgreSQL + Prisma Schema & Seed | **Complete** | 5 additive migrations applied to Supabase PostgreSQL |
| Restaurant Discovery, Menus & Recommendations | **Complete** | Search, dietary/Jain/allergen/budget filtering, composite indexes |
| Cart & Simulated Checkout/Tracking | **Complete** | Server-side pricing, single-restaurant validation, idempotency keys, `OrderStatusHistory` |
| Gemini Conversational AI & Persistent Chat | **Complete** | Multi-turn context, bounded retries, deterministic fallback, PostgreSQL chat history |
| Conversational & Safety Guardrails | **Complete** | Scope guard, prompt-injection defense, hard constraint locking, grounding verification |
| MCP Integration (HTTP + Stdio) | **Complete** | 5 HTTP discovery tools (`/api/mcp`) + 9 session-bound stdio/agent tools |
| Authentication & Protected Flows | **Complete (local build)** | Supabase Auth SSR + email recovery + auth-gated menus/cart/orders |
| Hosted Vercel Production Verification | **Pending Manual Check** | Confirm Vercel env vars, Supabase redirect URLs, and live `.vercel.app` routes after push |

---

## 10. Known Limitations

1. **Genuine Dataset Gaps on Official Intents `#20` and `#34`:** Both ask for `"a dessert under 150"` under vegetarian constraints in **Mumbai** (`#20`) and **Hyderabad** (`#34`). Inspection of `data/restaurants.json` and `data/dishes.json` confirms Hyderabad has `0` Desserts restaurants and `0` open vegetarian dishes priced `<= ₹150` (lowest is `₹184`), and Mumbai has `0` open vegetarian dessert dishes `<= ₹150`. Twiggy Genie refuses to fabricate items or exceed budgets, returning verified `noResultsGuidance` alternatives instead—yielding an honest `38/40 (95%)` score rather than weakening assertions.
2. **Simulated Payments & Delivery Tracking:** Checkout creates confirmed orders and `OrderStatusHistory` rows without processing real payments or live courier GPS telemetry.
3. **Public HTTP `/api/mcp` Access Model:** `/api/mcp` is a stateless public discovery endpoint (no authentication required) and intentionally excludes user-scoped `add_to_cart`/`place_order` tools, which run over the authenticated/session-bound MCP server (`src/mcp/stdio.ts` and internal agent client) and authenticated REST endpoints.
4. **External Cloud Verification Pending:** Live hosted Vercel deployment verification and Supabase hosted email-confirmation testing require checking the Vercel dashboard, setting production environment variables, and registering the production domain in Supabase Auth URL Configuration (`https://<app>.vercel.app/auth/callback` and `/reset-password`).
5. **Local `eval --live` Timing:** Running all 40 official intents live uses 3-second pacing plus bounded backoff on Gemini Free Tier HTTP `429` limits (~3–5 minutes total).

---

## 11. AI Usage Log

This repository was developed for the India AI Open competition using AI assistance with human verification at every stage:

| Category | Tool / Model Used | Purpose & Human Verification |
| --- | --- | --- |
| **Runtime Conversational AI** | Google Gemini (`gemini-3.5-flash-lite` via `@google/genai`) | Powers natural-language food discovery, multi-turn preference tracking, and MCP function calling in `src/agents/twiggy-agent.ts`, constrained by deterministic backend Zod schemas, database pricing, and `src/guardrails/`. |
| **Visual Assets** | Nano Banana image-generation subagents + curated local SVG artwork (`public/images/`) | Generated editorial hero/cuisine imagery (`hero-feast-photo.jpg`, `cuisine-grid-*.jpg`) and regional Indian food collages; manually mapped to restaurants/dishes in `src/lib/food-media.ts` and verified visually via Playwright. |
| **AI Coding Assistance** | Agentic AI coding assistant | Assisted with iterative scaffolding of Next.js App Router pages, Prisma migrations, Vitest/Playwright tests, MCP servers, guardrails, and documentation across Phases 1–19. All code changes were audited against `eslint`, `tsc --noEmit`, Vitest (`93 passed \| 1 skipped`), Playwright (`5 passed`), mocked evals (`57/57`), and live 40-intent Gemini evaluation (`38/40`). |

---

Built for **India AI Open** (`sowjanyasivvala-dot/twiggy-genie`).
