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
npx tsx evaluations/run-evals.ts --live
npx tsx evaluations/run-official-intents.ts --live
```

If `GEMINI_API_KEY` is not set, `--live` exits with an explicit error and never fabricates live results.

## Official Dataset Findings (`data/intents.json`)

- **39/40 (97.5%)** pass deterministically against the 120-restaurant, 3,000-dish catalog.
- **Case #34** (`"a dessert under 150"`, `city: "Hyderabad"`, `allergens: ["tree_nut"]`, `expect: { no_allergen: "tree_nut", max_total: 150 }`): returns `0` matches because the official catalog (`data/restaurants.json` + `data/dishes.json`) contains **0 open dishes under ₹150 in Hyderabad**. The recommendation engine reports `no_results` honestly rather than fabricating a dish or exceeding the ₹150 budget.

## Related Documentation

- [docs/evaluations.md](evaluations.md) — Detailed Phase 7 scenario schema and runner reference.
- [docs/guardrails.md](guardrails.md) — Conversational safety and grounding guardrails.
