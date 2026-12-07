# AgentsLIN — Architecture

## System Overview

```
CUSTOMER WEBSITE
       │
       ▼
┌──────────────────┐
│  /widget.js      │  (standalone vanilla JS, served by Next.js)
│  + /api/widget/  │  (public endpoint, identified by publicKey)
│      chat        │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  API LAYER       │  (Next.js API Routes — /api/*)
│  - Auth          │  (cookie-based sessions, PBKDF2 password hashing)
│  - Workspaces    │  (multi-tenant isolation via requireWorkspace())
│  - Context       │  (CRUD + ingestion + search)
│  - Agent         │  (config + versioning + publish/rollback)
│  - Conversations │  (list + detail + human takeover + streaming)
│  - Tickets       │  (CRUD + status lifecycle)
│  - Macros        │  (CRUD + search)
│  - Deploy        │  (widget config + publicKey)
│  - Admin         │  (overview + request inspector + costs + errors)
└────────┬─────────┘
         │
    ┌────┴────┐
    ▼         ▼
┌────────┐ ┌──────────────┐
│ Prisma │ │ AI Gateway   │
│ (DB)   │ │ (OpenRouter) │
└────────┘ └──────────────┘
```

## Authentication Flow
1. User signs up → `POST /api/auth/signup` → creates User + Workspace + WorkspaceMember + Session
2. Session token stored as httpOnly cookie (`rf_session`)
3. Every request → `getCurrentUser()` checks cookie → DB Session → User
4. `requireWorkspace()` checks WorkspaceMember for the requested workspaceId
5. Permission helpers (`canEdit`, `canDeploy`, `canManageTeam`) enforce role-based access

## AI Request Pipeline
1. Widget/customer sends message → `POST /api/widget/chat?pk=...`
2. Server looks up Deployment by publicKey → gets workspaceId + agentId
3. `runAgent()` pipeline:
   - Load agent config (model, temperature, guardrails, capabilities)
   - `assembleContext()` — intent detection + focused context retrieval
   - `buildAgentSystemPrompt()` — constructs system prompt with business context
   - `generate()` or `generateStream()` — calls OpenRouter API
   - `classifyDecision()` — determines answer/uncertain/escalate/refuse
   - Persist message + context + sources + decision
   - Record UsageEvent (tokens, cost, model)
   - Record RequestLog (full operational trace)
4. Response streamed back to widget via SSE

## Tenant Isolation
- Every protected API route calls `requireWorkspace(userId, workspaceId)`
- `requireWorkspace` checks `WorkspaceMember` table for (userId, workspaceId)
- All DB queries filter by `workspaceId` that was verified server-side
- Widget endpoint uses `publicKey` (not workspaceId) — publicKey only identifies the deployment

## Database
- **Local dev:** SQLite (`db/custom.db`)
- **Production:** PostgreSQL-ready (change `provider` in `schema.prisma`)
- **Models:** 29 models covering users, workspaces, context, agents, conversations, tickets, macros, usage, audit
- **Migrations:** Use `prisma db push` for dev; use `prisma migrate` for production

## AI Provider
- **Provider:** OpenRouter
- **Models:** `deepseek/deepseek-chat` (fast/balanced), `qwen/qwen3.7-flash` (premium/fallback)
- **Key:** Server-side only (`OPENROUTER_API_KEY` in `.env`)
- **Cost tracking:** Real token counts from provider response + estimated cost

## Widget Architecture
- **Standalone script:** `/widget.js?pk=<publicKey>` — vanilla JS, self-contained
- **React preview:** `SupportWidget` component in Deploy tab
- **Endpoint:** `/api/widget/chat?pk=<publicKey>` — streaming + non-streaming
- **Security:** Rate limited (30 req/IP/10min), no credentials exposed, publicKey only

## File Structure
```
src/
  app/
    api/           — 34 API route handlers
    widget.js/     — Standalone widget script generator
    page.tsx       — Root page (client-side view routing)
    layout.tsx     — Root layout (fonts, theme provider)
    globals.css    — Design system (colors, animations, utilities)
  components/
    views/         — 18 view components (home, build, context, agent, etc.)
    widget/        — React widget preview component
    *.tsx          — 16 shared components (voice-orb, logo, app-shell, etc.)
  lib/
    ai/            — AI gateway (OpenRouter integration)
    agent/         — Agent pipeline + builder + test cases
    context/       — Context engine (focused retrieval)
    demo/          — Demo data seeder
    *.ts           — Auth, session, API helpers, types, store, utils
prisma/
  schema.prisma    — 29 database models
docs/              — Documentation
```
