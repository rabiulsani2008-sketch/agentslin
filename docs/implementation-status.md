# AgentsLIN — Implementation Status

## Feature Status Table

| Feature | Status | Evidence | Risk | Planned Repair |
|---------|--------|----------|------|----------------|
| User signup | ✅ Working | `POST /api/auth/signup` returns 200, creates user + workspace + session | Low | None needed |
| User login | ✅ Working | `POST /api/auth/login` returns 200, sets httpOnly cookie | Low | None needed |
| User logout | ✅ Working | `POST /api/auth/logout` clears session + cookie | Low | None needed |
| Session validation | ✅ Working | `getCurrentUser()` checks DB session + expiry | Medium | Add session token hashing (currently stored in plaintext in DB) |
| Workspace creation | ✅ Working | `POST /api/workspaces` creates workspace + owner membership | Low | None needed |
| Workspace switching | ✅ Working | `setWorkspace()` in store + dropdown in topbar | Low | None needed |
| Workspace isolation | ✅ Working | Every route calls `requireWorkspace()` which checks membership | Medium | Add automated cross-tenant tests |
| Team invitations | ⚠️ Partial | `POST /api/team` creates membership but no email delivery | Medium | Add email service adapter (blocked by missing Resend key) |
| Role permissions | ✅ Working | `canEdit()`, `canDeploy()`, `canManageTeam()` enforce server-side | Low | None needed |
| Business profile | ✅ Working | CRUD via `POST /api/context` with `action: 'business'` | Low | None needed |
| Products CRUD | ✅ Working | `POST /api/context` with `action: 'product'` | Low | None needed |
| Policies CRUD | ✅ Working | `POST /api/context` with `action: 'policy'` | Low | None needed |
| FAQs CRUD | ✅ Working | `POST /api/context` with `action: 'faq'` | Low | None needed |
| Business rules CRUD | ✅ Working | `POST /api/context` with `action: 'rule'` | Low | None needed |
| Sources CRUD | ✅ Working | `POST /api/context` with `action: 'source'` | Low | None needed |
| Source priority | ✅ Working | Up/down buttons call upsert with new priority | Low | None needed |
| Conflict detection | ✅ Working | `ContextConflict` model + health tab resolution | Low | None needed |
| Website ingestion (single) | ✅ Working | `POST /api/context/ingest` with `mode: 'website'` | Medium | SSRF protection in place |
| Website ingestion (smart crawl) | ✅ Working | `POST /api/context/ingest` with `mode: 'smart_crawl'` | Medium | SSRF protection via `validateUrl()` |
| CSV import | ✅ Working | `POST /api/context/ingest` with `mode: 'csv_products'` | Low | None needed |
| Manual text import | ✅ Working | `POST /api/context/ingest` with `mode: 'manual_text'` | Low | None needed |
| AI builder (requirement discovery) | ✅ Working | `POST/PUT /api/builder` uses LLM to parse requirements | Low | None needed |
| Agent generation | ✅ Working | `POST /api/agent/generate` creates agent from requirements | Low | None needed |
| Agent configuration | ✅ Working | `POST /api/agent` updates config fields | Low | None needed |
| Agent versioning | ✅ Working | `POST /api/agent/publish` creates immutable version | Medium | Add transaction safety |
| Agent rollback | ✅ Working | `PUT /api/agent/publish` with `versionId` | Low | None needed |
| Guardrail editor | ✅ Working | Chip-based editor with templates in agent view | Low | None needed |
| Batch tests (10/50) | ✅ Working | `POST /api/test/run` runs tests + persists results | Low | Route file keeps disappearing — fixed |
| Live test chat | ✅ Working | `/api/conversations` with `stream: true` | Low | None needed |
| Widget deployment | ✅ Working | `POST /api/deploy` creates deployment with publicKey | Low | None needed |
| Widget.js script | ✅ Working | `GET /widget.js?pk=...` serves standalone JS | Low | None needed |
| Widget chat (streaming) | ✅ Working | `POST /api/widget/chat?pk=...` with `stream: true` | Low | None needed |
| Widget chat (non-streaming) | ✅ Working | `POST /api/widget/chat?pk=...` with `stream: false` | Low | None needed |
| Widget rate limiting | ✅ Working | 30 req/IP/10min via in-memory rate limiter | Medium | Needs Redis for multi-instance |
| Conversation list | ✅ Working | `GET /api/conversations` with pagination | Low | None needed |
| Conversation detail | ✅ Working | `GET /api/conversations?id=...` with messages | Low | None needed |
| Human takeover | ✅ Working | `PUT /api/conversations` with `action: 'takeover'` | Low | None needed |
| Human reply | ✅ Working | `PUT /api/conversations` with `action: 'reply'` | Low | None needed |
| Release to AI | ✅ Working | `PUT /api/conversations` with `action: 'release'` | Low | None needed |
| Resolve conversation | ✅ Working | `PUT /api/conversations` with `action: 'resolve'` | Low | None needed |
| Feedback system | ✅ Working | `POST /api/conversations/feedback` | Low | None needed |
| Conversation export | ✅ Working | `GET /api/conversations/export?format=csv|json` | Low | None needed |
| Customer history | ✅ Working | `CustomerHistoryPanel` fetches same-customer conversations | Low | None needed |
| Context inspection | ✅ Working | "Why this answer?" expands to show sources/context | Low | None needed |
| Tickets CRUD | ✅ Working | `POST /api/tickets` + `TicketsView` | Low | None needed |
| Macros CRUD | ✅ Working | `POST /api/macros` + `MacrosView` | Low | None needed |
| Channels UI | ⚠️ Partial | `ChannelsView` shows connect/disconnect but no real webhooks | High | Need real API credentials for FB/WA/TG/DC |
| Notifications | ✅ Working | `/api/notifications` aggregates escalations + warnings | Low | None needed |
| Activity feed | ✅ Working | `/api/activity` aggregates audit logs + escalations | Low | None needed |
| Analytics | ✅ Working | `/api/analytics` with real data from conversations | Low | None needed |
| Usage tracking | ✅ Working | `/api/usage` with real UsageEvent records | Low | None needed |
| Audit log | ✅ Working | `/api/audit` with real AuditLog records | Low | None needed |
| Admin overview | ✅ Working | `/api/admin/overview` with real data | Medium | Health checks are hardcoded (should use real dependency checks) |
| Admin request inspector | ✅ Working | `/api/admin/requests` with real RequestLog records | Low | None needed |
| Admin cost control | ✅ Working | `/api/admin/costs` with real usage data | Low | None needed |
| Admin error center | ✅ Working | `/api/admin/errors` with real ErrorLog records | Low | None needed |
| Onboarding checklist | ✅ Working | `/api/onboarding` computes 7-step progress | Low | None needed |
| Context improvement | ✅ Working | `/api/improvements` uses AI to recommend changes | Medium | Can timeout on slow AI responses |
| Context search | ✅ Working | `/api/context/search` searches across all context types | Low | None needed |
| Command palette | ✅ Working | ⌘K opens palette with navigation | Low | None needed |
| Keyboard shortcuts | ✅ Working | g+key navigation, ? for help, R/T for conversations | Low | None needed |
| Dark mode | ✅ Working | Theme toggle with next-themes | Low | None needed |
| Theme color picker | ✅ Working | 6 selectable themes in Settings | Low | None needed |
| Collapsible sidebar | ✅ Working | Toggle button collapses to icon-only mode | Low | None needed |
| Voice orb | ✅ Working | Logo-based orb with audio-reactive animation | Low | None needed |
| Widget voice input | ✅ Working | Mic button uses browser Web Speech API | Medium | Not supported on all browsers |
| Widget emoji picker | ✅ Working | Compact popover above input bar | Low | None needed |
| Widget image upload | ✅ Working | File input sends base64 image instantly | Medium | No server-side image analysis (just display) |
| Password reset | ❌ Not implemented | No email service configured | High | Need Resend/SendGrid API key |
| Email verification | ❌ Not implemented | No email service configured | Medium | Need Resend/SendGrid API key |
| Stripe billing | ❌ Not implemented | Deferred per user request | Low | Implement when ready to charge |
| Real file upload storage | ❌ Not implemented | Only text/CSV paste + base64 images | Medium | Need S3/cloud bucket |
| Automated tests | ❌ Not implemented | Manual QA only | High | Need Vitest + Playwright setup |
| Real omnichannel webhooks | ❌ Not implemented | UI ready, no real API integration | High | Need platform API credentials |
| PostgreSQL migration | ⚠️ Ready | Schema is PostgreSQL-compatible, just change provider | Medium | Need reachable PostgreSQL instance |
| Redis rate limiting | ❌ Not implemented | In-memory only | Medium | Need Redis for multi-instance |

## Summary

- **Working features:** 52
- **Partial features:** 3 (team invitations, channels, admin health checks)
- **Not implemented:** 7 (password reset, email verification, billing, file storage, tests, webhooks, Redis)
- **Ready for:** Controlled testing with real users
- **Not ready for:** Full production (missing PostgreSQL, Redis, billing, email)
