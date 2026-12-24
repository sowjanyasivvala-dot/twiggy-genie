# Twiggy Genie Evaluation Framework

The Phase 7 evaluation framework verifies Twiggy Genie's conversational intent handling, guardrails, MCP tool integration, cart/order logic, and multi-turn memory against an isolated fixture dataset (`evaluations/mock-fixture.ts`).

## Evaluation Dataset (`evaluations/intents.json`)

`evaluations/intents.json` contains **57** multi-turn and single-turn scenarios spanning 16 categories:

- `restaurant_search`
- `menu_retrieval`
- `dish_recommendations`
- `budget_recommendations`
- `vegetarian_preferences`
- `dietary_restrictions`
- `cart_operations`
- `quantity_changes`
- `item_removal`
- `order_confirmation`
- `order_status`
- `ambiguous_requests`
- `unavailable_dishes`
- `invalid_ids`
- `multi_turn`
- `out_of_scope`

Each scenario defines `turns`, optional user `profile` constraints, deterministic `mockToolCall` / `mockFinalText` stubs for offline runs, and structured assertions (`expect`).

## Running Evaluations

From `twiggy-genie/`:

### Deterministic Mocked Evaluation (Default)

```bash
npm run eval
```

Runs all scenarios through `runTwiggyAgentTurn`, the MCP client/server (`createTwiggyMcpClient`), the Phase 7 guardrails, and the isolated in-memory Prisma fixture (`createIsolatedEvalPrisma`), without touching production Supabase.

Expected output:

```text
Twiggy Genie Evaluations (mock mode): 57/57 passed (100%)
```

### Live Gemini Evaluation (Optional)

Requires `GEMINI_API_KEY` in `twiggy-genie/.env`:

```bash
npx tsx evaluations/run-evals.ts --live
```

Or on PowerShell / bash via environment variable:

```bash
EVAL_MODE=live npm run eval
```

If `GEMINI_API_KEY` is not set, `--live` exits with a non-zero error instead of fabricating live results.

## Limitations

- Mocked mode verifies the full agent, guardrail, MCP transport, schema validation, session memory, and service stack deterministically, while replacing only the Gemini LLM call with scripted tool calls.
- Live mode (`--live`) uses non-deterministic Gemini phrasing and tool choices, so wording assertions may vary across model versions even when tool behavior is correct.
