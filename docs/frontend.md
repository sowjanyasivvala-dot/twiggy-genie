# Twiggy Genie Frontend Architecture

Phase 8 delivers a multi-route Next.js App Router frontend styled with Tailwind CSS, warm food-inspired colors, light/dark themes, and persistent cart/session state.

## Pages & Routes

| Route | Component | Purpose |
| --- | --- | --- |
| `/` | `HomeExperience` | Hero search bar, cuisine categories, popular open restaurants, trending dishes, and personalized recommendation finder. |
| `/assistant` | `AgentChat` + `CartPanel` | Dedicated Gemini AI chat workspace with dietary/budget/allergen selectors, New Conversation button, restaurant/dish cards, cart actions, and order confirmation. |
| `/restaurants` | `RestaurantExplorer` | Filterable catalog of all 120 restaurants by city, cuisine, open status, and search query. |
| `/restaurants/[id]` | `RestaurantMenuView` + `CartPanel` | Restaurant profile, open/closed status banner, dietary/veg/Jain/search menu filters, allergen tags, and Add-to-Cart steppers. |
| `/cart` | `CartPanel` | Full-page cart summary, quantity controls, backend-verified totals, simulated checkout form, and order link. |
| `/orders/[id]` | `OrderTracker` | Order confirmation receipt, simulated delivery notice, itemized totals, status timeline, and live status refresh. |

## Layout & Shared State

- **`src/components/layout/AppShell.tsx`**: Wraps all routes in `CartProvider` and renders `Navbar`, `Footer`, and the slide-over `CartDrawer`.
- **`src/components/commerce/CartProvider.tsx`**: Persists the browser `sessionId` in `localStorage`, keeps `/api/cart` synchronized across pages, exposes `openCart`/`closeCart` drawer controls, and supports `rotateSession()` for starting fresh AI conversations.
- **`src/components/layout/Navbar.tsx`**: Sticky navigation bar with mobile menu drawer, light/dark theme toggle (`localStorage`), and live cart item/total counter.

## API Integration

- `POST /api/agent/chat` — Conversational AI chat with persistent PostgreSQL `conversationId`, dietary/budget/allergen `profile`, and explicit `confirmOrder` support.
- `GET/POST /api/conversations` & `GET/DELETE /api/conversations/[id]` — Session-isolated PostgreSQL conversation history listing, creation, reload, and deletion.
- `POST /api/recommend` — Natural-language recommendation finder and trending dishes.
- `GET /api/restaurants` & `GET /api/restaurants/[id]/menu` — Live restaurant discovery and menu filtering.
- `GET/POST/PATCH/DELETE /api/cart` — Server-verified cart CRUD.
- `POST /api/orders` & `GET /api/orders/[id]` — Atomic simulated order creation and tracking.

## Local Setup

1. Install dependencies: `npm install`
2. Configure `.env` (`DATABASE_URL`, `DIRECT_URL`, and `GEMINI_API_KEY` for live AI chat).
3. Start the app: `npm run dev`
4. Run frontend + backend tests: `npm run test`

## Known Limitations

- Order placement and delivery tracking are simulated (no real payment gateway or live courier dispatch).
- Live Gemini responses in `/assistant` require `GEMINI_API_KEY` in `twiggy-genie/.env`; when omitted, `/api/agent/chat` returns a friendly `503` configuration notice.
- Custom SVG illustrations in `public/images/` are used for fast offline-safe rendering in place of external photography URLs.
