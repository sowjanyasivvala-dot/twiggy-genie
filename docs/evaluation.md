# Twiggy Genie Evaluation Guide

Twiggy Genie maintains two complementary evaluation suites:

1. **Conversational & Guardrail Scenario Suite (`evaluations/intents.json`, `npm run eval`)** — 57 single-turn and multi-turn scenarios testing search, menus, recommendations, dietary safety, cart mutations, order confirmation, order tracking, ambiguity handling, and out-of-scope/prompt-injection refusals.
2. **Official Competition Intent Suite (`data/intents.json`, `npm run eval:official`)** — All 40 official intents evaluated against the full 120-restaurant, 3,000-dish dataset (`data/restaurants.json` and `data/dishes.json`) via an isolated in-memory Prisma adapter (`createOfficialCatalogPrisma`).

## Commands

### 1. Deterministic Mocked Evaluations (No API Key Required)

```bash
npm run eval
npm run eval:official
```

For strict CI failure on any official intent failure:
```bash
npx tsx evaluations/run-official-intents.ts --strict
```

### 2. Live Gemini Evaluations (Requires `GEMINI_API_KEY`)

Add `GEMINI_API_KEY=<your-key>` to `twiggy-genie/.env`, then run:

```bash
npm run eval -- --live
npm run eval:official -- --live
```

Both scripts print per-mode totals, passed/failed counts, accuracy percentage, individual failure details, and per-run/average response times (`total=...ms avg=...ms`). If `GEMINI_API_KEY` is not set, `--live` exits with an explicit error and never fabricates live results.

## Official Dataset Findings (`data/intents.json`)

- **39/40 (97.5%)** pass deterministically against the 120-restaurant, 3,000-dish catalog.
- **Case #34 Investigation (`"a dessert under 150"`, `city: "Hyderabad"`, `diet: "veg"`, `allergens: ["tree_nut"]`, `expect: { no_allergen: "tree_nut", max_total: 150 }`):**
  - **Root cause:** In `data/restaurants.json`, Hyderabad has 0 `Desserts`-cuisine restaurants (only `Biryani`, `South Indian`, `Seafood`, and `Healthy`), and across all open restaurants in Hyderabad (`194` veg tree-nut-free dishes), the lowest dish price in `data/dishes.json` is **₹184** (`Mysore Masala Dosa` and `Idli Sambar` at `Chaat Darbar 34`). Meanwhile, `Desserts` dishes under ₹150 (`88` veg tree-nut-free options such as `Fruit Custard` and `Gulab Jamun (Large)` at ₹148) exist only in other cities (such as Bengaluru).
  - **Runtime behavior (`noResultsGuidance`):** Instead of returning fake menu items or exceeding ₹150, `recommendFood` (`status: "no_results"`) returns database-verified `noResultsGuidance` citing real open Hyderabad minimums (starting at ₹184) and real cross-city within-budget `Desserts` alternatives (starting at ₹148 in Bengaluru), and `verifyAgentResponseGrounding` blocks any hallucinated LLM prices.
  - **Evaluation integrity:** Original expectations in `data/intents.json` are preserved untouched, so strict checks continue to report Case #34 honestly (`39/40` / `97.5%`).

## Related Documentation

- [docs/evaluations.md](evaluations.md) — Detailed Phase 7 scenario schema and runner reference.
- [docs/guardrails.md](guardrails.md) — Conversational safety and grounding guardrails.
