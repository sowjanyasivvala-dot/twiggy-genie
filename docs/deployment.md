# Twiggy Genie Production Deployment Guide (Vercel + Supabase)

This guide describes how to deploy Twiggy Genie to Vercel with Supabase PostgreSQL, Prisma ORM, Gemini AI, and the stateless HTTP MCP server (`/api/mcp`).

## 1. Prerequisites

- GitHub repository pushed on `develop` (and promoted to `main` when ready for production release).
- Supabase PostgreSQL project with the 3 Prisma migrations applied and seeded (`120` restaurants, `3,000` dishes).
- Google AI Studio / Gemini API key (`GEMINI_API_KEY`) for live conversational AI.

## 2. Required Environment Variables

Configure these in **Vercel Project Settings -> Environment Variables** (never commit real secrets or `.env` files to Git):

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection string (used at runtime by Prisma `PrismaPg` adapter). |
| `DIRECT_URL` | Yes (for migrations/builds) | Direct PostgreSQL URL used by `prisma7.config.ts` during migrations. |
| `GEMINI_API_KEY` | Yes (for live AI) | Server-only Google Gemini API key for `/api/agent/chat`. |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite`. |
| `GEMINI_TIMEOUT_MS` | Optional | Request timeout in ms (defaults to `25000`). |
| `GEMINI_MAX_RETRIES` | Optional | Bounded transient retry attempts (defaults to `2`, max `4`). |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes (for Auth) | Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes (for Auth) | Supabase publishable anon key used for browser & SSR cookie Auth sessions. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-side Supabase service role key (never expose to browser). |

### Supabase Auth Dashboard Configuration

In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** Your production URL (e.g. `https://<app>.vercel.app`, or `http://localhost:3000` locally)
- **Additional Redirect URLs:**
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/reset-password`
  - `https://<app>.vercel.app/auth/callback`
  - `https://<app>.vercel.app/reset-password`
  - `https://*-<scope>.vercel.app/auth/callback` (if using Vercel previews)
- **Email Auth Provider:** Keep **Confirm email** enabled for verification on `/signup`, and configure SMTP if sending beyond Supabase's built-in rate limit.

## 3. PostgreSQL & Prisma Production Setup

1. Verify migrations against your production/staging database (non-destructive):
   ```bash
   npx prisma migrate status --config=prisma7.config.ts
   ```
2. Apply any pending migrations without resetting data:
   ```bash
   npx prisma migrate deploy --config=prisma7.config.ts
   ```
3. Verify the catalog counts (`120` restaurants, `3,000` dishes) via `GET /api/health` or Prisma.

## 4. Vercel Deployment Steps

1. In Vercel, import the `twiggy-genie` repository and set **Root Directory** to `twiggy-genie` (if deploying from the monorepo folder) or repository root if `twiggy-genie/` is the repo root.
2. `vercel.json` configures:
   - **Framework Preset:** `nextjs`
   - **Install Command:** `npm install` (automatically runs `postinstall`: `prisma generate`)
   - **Build Command:** `npx prisma generate --config=prisma7.config.ts && npm run build`
3. Add all required environment variables from Section 2 for **Production** and **Preview**.
4. Deploy **Preview** from `develop` first, run verification checks, and merge `develop` -> `main` only after sign-off.

## 5. Post-Deployment Verification Checklist

- [ ] `GET /api/health` returns `200 OK` with `"database": "connected"` and `"catalog": { "restaurants": 120, "dishes": 3000 }`.
- [ ] `GET /api/health` confirms `"gemini": { "configured": true }`.
- [ ] `GET /` loads hero, cuisine categories, popular restaurants, and trending dishes.
- [ ] `GET /restaurants` and `GET /restaurants/R001` display real menu dishes and allow cart additions.
- [ ] `POST /api/agent/chat` responds via live Gemini, persists turns in PostgreSQL, and requires confirmation before placing orders.
- [ ] `GET /api/mcp` and `POST /api/mcp` respond with the 5 discovery tools (`search_restaurants`, `get_restaurant_details`, `search_dishes`, `recommend_restaurants`, `get_menu`).

## 6. Rollback Instructions

1. In the **Vercel Dashboard -> Deployments**, select the previous healthy deployment and click **Promote to Production** for instant traffic rollback.
2. If a code regression is on `main`, revert the merge commit on a hotfix branch (`git revert -m 1 <merge-commit>`) and redeploy.
3. Because all Prisma migrations (`20261224054910_init_catalog`, `20261224062000_add_commerce_cart_orders`, `20261224073200_add_persistent_conversations`) are strictly additive, rolling back application code remains schema-compatible without destructive database rollbacks.

## 7. Troubleshooting

- **`/api/health` returns `503 degraded`:** Confirm `DATABASE_URL` in Vercel uses the Supabase connection pooler (`?pgbouncer=true` or port `6543`/`5432` pooler) and the project is not paused.
- **`POST /api/agent/chat` returns `503 GEMINI_UNAVAILABLE` or `504 GEMINI_TIMEOUT`:** Verify `GEMINI_API_KEY` is set for the active Vercel environment (**Preview** vs **Production**), ensure quota is available, or raise `GEMINI_TIMEOUT_MS` (default `25000`).
- **Vercel Prisma build fails (`Cannot find module .../generated/prisma`):** Ensure the build command runs `npx prisma generate --config=prisma7.config.ts && npm run build` (configured in `vercel.json`).
- **Preview CLI deployment auth error:** Install/authenticate Vercel CLI (`npm i -g vercel && vercel login`) or provide `VERCEL_TOKEN` in your shell before running `vercel deploy`.

## 8. Known Limitations

- Orders and delivery tracking are simulated (no real payment processor or courier dispatch).
- `/api/mcp` is a stateless public discovery endpoint and does not require bearer auth by default.
- Live Gemini evaluation and preview AI chat require configuring a valid `GEMINI_API_KEY`.
- In the official 120-restaurant/3,000-dish catalog, Hyderabad contains 0 `Desserts`-cuisine restaurants and no open dishes priced at or below ₹150 (`no_results` guidance reports genuine catalog limits and DB-verified alternatives).
