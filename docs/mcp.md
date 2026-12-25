# Twiggy Genie MCP Server

Twiggy Genie exposes Model Context Protocol (MCP) integrations using the official `@modelcontextprotocol/sdk`:

1. **HTTP Streamable MCP Server (`/api/mcp`)** — Stateless JSON-RPC HTTP endpoint for external AI clients to discover restaurants, search dishes, inspect menus, and request ranked recommendations using live PostgreSQL/Prisma services without accessing private conversations or credentials.
2. **Stdio Commerce MCP Server (`src/mcp/stdio.ts`)** — Session-bound local stdio transport exposing full commerce, cart, and order workflows for the internal agent and local MCP tools.

## Architecture

```text
src/mcp/
├── server.ts                       # createDiscoveryMcpServer (HTTP) + createTwiggyMcpServer (session-bound)
├── http-handler.ts                 # WebStandardStreamableHTTPServerTransport adapter for /api/mcp
├── client.ts                       # In-memory MCP client wrapper used by Gemini agent
├── stdio.ts                        # Local stdio MCP entrypoint (npm run mcp:start)
├── schemas/
│   └── discovery.ts                # Strict Zod input schemas for all 5 HTTP discovery tools
├── types/
│   └── discovery.ts                # Structured response types for HTTP discovery tools
└── tools/
    ├── discovery-tools.ts          # Phase 10 HTTP discovery & recommendation tool handlers
    └── register-commerce-tools.ts  # Session-bound commerce tool registration
```

All tools reuse existing Prisma services (`listRestaurants`, `getRestaurantMenu`, `recommendFood`, `searchCatalogDishes`) and sanitize untrusted catalog descriptions before returning output.

## HTTP MCP Endpoint (`/api/mcp`)

- **Endpoint:** `POST /api/mcp` (MCP Streamable HTTP JSON-RPC)
- **Discovery Metadata:** `GET /api/mcp` returns server name, version, transport, and registered tool names.

### Available HTTP MCP Tools

#### 1. `search_restaurants`
Search restaurants by city, cuisine, location, budget/price band, minimum rating, open status, and keyword.
- **Parameters:** `city?`, `cuisine?`, `location?`, `maxBudget?` (INR), `priceBand?` (`1..4`), `minRating?` (`0..5`), `isOpen?`, `search?`, `limit?` (`1..20`, default `10`)

#### 2. `get_restaurant_details`
Retrieve restaurant profile details by ID along with its available menu.
- **Parameters:** `restaurantId` (required, e.g. `"R001"`), `includeMenu?` (`boolean`, default `true`)

#### 3. `search_dishes`
Search dishes by name/query, cuisine, meal category, veg/egg/nonveg diet, Jain suitability, max price, minimum rating, sort order, and allergen exclusions.
- **Parameters:** `query?`, `name?`, `cuisine?`, `category?` (`breakfast | lunch | dinner | snack | dessert`), `vegType?` (`veg | egg | nonveg`), `jainFriendly?`, `maxPrice?`, `minRating?` (`0..5`), `excludeAllergens?`, `city?`, `isOpenOnly?` (default `true`), `sortBy?` (`rating | price | price_asc | price_desc | prep_minutes`), `limit?` (`1..20`, default `10`)

#### 4. `recommend_restaurants`
Generate ranked restaurant recommendations with top matching dishes based on user preferences.
- **Parameters:** `query?`, `cuisine?`, `location?`, `city?`, `maxBudget?`, `vegType?`, `jainFriendly?`, `excludedAllergens?`, `minRating?`, `limit?` (`1..15`, default `6`)

#### 5. `get_menu`
Retrieve the menu of a selected restaurant with optional dietary, price, allergen, and search filters.
- **Parameters:** `restaurantId` (required), `vegType?`, `jainFriendly?`, `maxPrice?`, `excludeAllergens?`, `search?`

## Example Requests & Responses

### Initialize & Call `search_restaurants` (`POST /api/mcp`)

Headers required by MCP Streamable HTTP:
- `Content-Type: application/json`
- `Accept: application/json, text/event-stream`

Request:
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_restaurants",
    "arguments": {
      "city": "Hyderabad",
      "cuisine": "Biryani",
      "minRating": 4.0,
      "isOpen": true,
      "limit": 5
    }
  }
}
```

Response (`200 OK`):
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "isError": false,
    "content": [
      {
        "type": "text",
        "text": "{\"restaurants\":[{\"id\":\"R004\",\"name\":\"Royal Corner 4\",\"city\":\"Hyderabad\",\"cuisine\":\"Biryani\",\"rating\":4.1,\"open_hours\":\"10:00-23:00\",\"is_open\":true,\"price_band\":2,\"dishCount\":25}],\"total\":1}"
      }
    ]
  }
}
```

### Call `recommend_restaurants`

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "recommend_restaurants",
    "arguments": {
      "cuisine": "South Indian",
      "city": "Bengaluru",
      "vegType": "veg",
      "maxBudget": 250,
      "limit": 3
    }
  }
}
```

## Local Development & External Client Integration

### Start Local Next.js Server (Exposes `/api/mcp`)

```bash
npm run dev
# HTTP MCP available at http://localhost:3000/api/mcp
```

Quick metadata check:
```bash
curl http://localhost:3000/api/mcp
```

### Connect with MCP TypeScript SDK (`StreamableHTTPClientTransport`)

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "external-ai-app", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(
  new URL("http://localhost:3000/api/mcp")
);
await client.connect(transport);
const tools = await client.listTools();
const res = await client.callTool({
  name: "search_dishes",
  arguments: { vegType: "veg", maxPrice: 200, city: "Bengaluru" },
});
await client.close();
```

### External MCP Inspector / Remote Client Config

```json
{
  "mcpServers": {
    "twiggy-genie-http": {
      "type": "streamable-http",
      "url": "http://localhost:3000/api/mcp"
    }
  }
}
```

### Standalone Stdio MCP Server (Full Commerce + Cart + Orders)

```bash
npm run mcp:start
```

Inspect stdio tools:
```bash
npx @modelcontextprotocol/inspector npx tsx src/mcp/stdio.ts
```
