# Twiggy Genie

### Your cravings. Your rules. One conversation.

An AI-powered conversational food ordering platform built for the India AI Open competition.

## Overview

Twiggy Genie enables users to discover restaurants, find suitable meals, manage their cart and place orders through natural-language conversations.

The platform uses Agentic AI and Model Context Protocol (MCP) to connect AI assistants with real commerce tools while enforcing dietary preferences, allergen constraints and budget limits.

## Key Features

- Intelligent conversational food ordering
- MCP-powered tool integration
- Restaurant and menu discovery
- Dietary and allergen validation
- Budget-aware recommendations
- Smart cart management
- Human-confirmed order placement
- Order tracking
- External AI client compatibility
- Agent evaluation and testing

## Technology Stack

- Next.js
- TypeScript
- Tailwind CSS
- Gemini API
- Model Context Protocol
- PostgreSQL
- Supabase
- Prisma
- Vitest
- Vercel

## Architecture

The AI agent interacts with commerce services through standardized MCP tools. Backend validation enforces business rules independently of AI-generated responses.

## Project Status

Under active development for the India AI Open competition.

## Getting Started

- Run the Next.js development server: `npm run dev`
- Run the unit & integration test suite: `npm run test`
- Run browser end-to-end Playwright tests: `npm run test:e2e` (after `npm run build`)
- Run the conversational & official dataset evaluations: `npm run eval` and `npm run eval:official` (see [docs/evaluation.md](docs/evaluation.md))
- Start the standalone stdio MCP server: `npm run mcp:start` or connect external AI apps to `/api/mcp` (see [docs/mcp.md](docs/mcp.md))
- Review backend architecture, ERD, APIs, and official dataset compliance: [docs/architecture.md](docs/architecture.md)
- Review conversational safety & guardrail rules: [docs/guardrails.md](docs/guardrails.md)
- Explore frontend routes, persistent history UI, and components: [docs/frontend.md](docs/frontend.md)
- Prepare production deployment on Vercel + Supabase: [docs/deployment.md](docs/deployment.md)

## Team

Add team member names and roles here.

---

Built for India AI Open.
