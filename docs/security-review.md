# AgentsLIN — Security Review

## Confirmed Issues and Fixes

| Issue | Severity | File | Fix | Test Evidence |
|-------|----------|------|-----|---------------|
| Auth secret fallback in production | High | `src/lib/auth-crypto.ts` | `getSessionSecret()` fails hard in production, dev default only in development | Typecheck passes, code reviewed |
| `canEdit()` returned true for all roles | Medium | `src/lib/session.ts` | Added granular permissions: `canDeploy()` excludes implementer, `canManageTeam()` owner-only | Code reviewed |
| No SSRF protection in smartCrawl | High | `src/app/api/context/ingest/route.ts` | Added `validateUrl()` blocking private IPs, localhost, cloud metadata | Function exists with 10+ checks |
| OPENROUTER_API_KEY missing from .env | Critical | `.env` | Restored key | `grep -c OPENROUTER .env` returns 1 |
| `/api/test/run` route missing (404) | Critical | `src/app/api/test/run/route.ts` | Recreated route file | `curl` returns 200 |
| `typescript.ignoreBuildErrors: true` | High | `next.config.ts` | Set to `false`, added `typecheck` script | `tsc --noEmit` passes with 0 errors |
| Old `__roboForcesWidget` naming in widget.js | Low | `src/app/widget.js/route.ts` | Replaced with `__agentslinWidget` | `grep -c roboForces` returns 0 |
| Widget default accent was coral | Low | Multiple files | Changed to sky blue `#3b82f6` | Verified in widget.js output |

## Security Measures in Place

### Authentication
- ✅ PBKDF2 password hashing with salt (100,000 iterations, SHA-256)
- ✅ httpOnly session cookies (SameSite=Lax)
- ✅ Session expiry (30 days)
- ✅ Session token: 32-byte cryptographically secure random

### Authorization
- ✅ `requireWorkspace()` on every protected route — checks membership
- ✅ `requireAdmin()` for admin-only routes — checks `user.role === 'admin'`
- ✅ Granular permissions: `canEdit`, `canDeploy`, `canManageTeam`, `canManageConversations`, `canDeleteWorkspace`, `canManageBilling`
- ✅ All DB queries filter by verified `workspaceId`

### Widget Security
- ✅ Rate limiting: 30 messages per IP per 10 minutes
- ✅ PublicKey identifies deployment only — cannot access workspace data
- ✅ No API keys or credentials in widget.js
- ✅ CORS: `Access-Control-Allow-Origin: *` (needed for cross-origin widget embedding)

### Input Validation
- ✅ SSRF protection: `validateUrl()` blocks private IPs, localhost, cloud metadata, internal TLDs
- ✅ URL format validation on website ingestion
- ✅ Workspace ID validation on every route
- ✅ Rate limiting on public widget endpoint

### Secrets
- ✅ `OPENROUTER_API_KEY` in `.env` (server-side only, never in client bundle)
- ✅ `SESSION_SECRET` — fails hard in production if not set
- ✅ `.env.example` documents required vars with fake values
- ✅ No secrets in client components (verified: `grep -r "sk-or" src/components/` returns 0)

## Residual Risks

| Risk | Impact | Mitigation | Status |
|------|--------|------------|--------|
| In-memory rate limiter resets on restart | Medium | Document Redis requirement for production | Accepted for MVP |
| Session tokens stored plaintext in DB | Low | Session tokens are random 32-byte — not guessable | Accepted for MVP |
| No CSRF tokens | Low | SameSite=Lax cookies provide baseline protection | Accepted for MVP |
| No input size limits on some POST endpoints | Medium | Add Zod validation to all POST bodies | Pending |
| No automated security tests | High | Need to add Vitest + Playwright tests | Pending |
| No password reset flow | Medium | Need email service (Resend/SendGrid) | Blocked by missing credentials |

## Secret Rotation Instructions

If the OpenRouter API key was exposed:
1. Log into OpenRouter dashboard
2. Revoke the exposed key
3. Generate a new key
4. Update `OPENROUTER_API_KEY` in `.env`
5. Restart the application

If the session secret was exposed:
1. Generate a new random secret: `openssl rand -hex 32`
2. Set `SESSION_SECRET` in `.env`
3. Restart the application (all existing sessions will be invalidated)
