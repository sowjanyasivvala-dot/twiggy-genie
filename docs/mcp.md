# Twiggy Genie MCP Server

Twiggy Genie exposes its food discovery, cart, and order capabilities through a Model Context Protocol (MCP) server built with `@modelcontextprotocol/sdk`.

## Available Tools

1. `search_restaurants` — Filter restaurants by city, cuisine, open status, price band, or text search.
2. `get_restaurant_menu` — Fetch a restaurant's profile and menu filtered by diet (`veg`, `egg`, `nonveg`), Jain suitability, max price, allergens, or dish name.
3. `recommend_dishes` — Natural-language dish recommendation and ranking over open restaurants.
4. `get_cart` — Retrieve the bound session's cart with server-computed prices and totals.
5. `add_to_cart` — Add a dish by `dishId`, 1-based `itemIndex`, or `dishName` with quantity validation (`1..50`) and open-restaurant checks.
6. `update_cart_quantity` — Update a cart item's quantity (`0..50`, where `0` removes the item).
7. `remove_from_cart` — Remove a specific item or clear the cart (`removeAll: true`).
8. `place_order` — Two-step order placement requiring preview (`needs_confirmation`) before explicit confirmation, with `idempotencyKey` support and atomic cart consumption.
9. `get_order_status` — Check order status for orders belonging to the bound session.

## Starting the MCP Server (Stdio)

From `twiggy-genie/`:

```bash
npm run mcp:start
```

Optional environment variables:

- `DATABASE_URL` (required for PostgreSQL access via Prisma)
- `MCP_SESSION_ID` (optional dedicated session identifier; if omitted, a unique `mcp_<uuid>` session ID is generated per process—shared `"default"` is rejected)

## Inspecting Available Tools

Using the official MCP Inspector:

```bash
npx @modelcontextprotocol/inspector npx tsx src/mcp/stdio.ts
```

Or programmatically via `createTwiggyMcpClient` (`src/mcp/client.ts`):

```ts
const mcp = await createTwiggyMcpClient({ sessionId: "session_123" });
const tools = await mcp.listTools();
await mcp.close();
```

## External MCP Client Configuration Example

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": ["tsx", "src/mcp/stdio.ts"],
      "cwd": "/path/to/twiggy-genie",
      "env": {
        "MCP_SESSION_ID": "external_client_session_1"
      }
    }
  }
}
```
