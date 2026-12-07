# AgentsLIN — Product Assumptions

## Assumptions Made

1. **Initial customer segment:** Online stores and small support teams (based on demo data: clothing store with products, policies, FAQs)

2. **Primary languages:** English and Bangla (both supported in agent config and widget)

3. **Brand:** AgentsLIN (confirmed by user), logo provided at `/public/logo.png`, sky blue (#3b82f6) as default accent color

4. **Roles:** Owner, Manager, Implementer
   - Owner: full access including team management, billing, deletion
   - Manager: manage conversations, tickets, macros, agent config, context — no team/billing
   - Implementer: build/edit agent + context, run tests — no deploy, no team management

5. **Plans:** Free tier for MVP (no billing implemented). Usage is tracked but not limited.

6. **AI model:** `deepseek/deepseek-chat` for fast/balanced tiers, `qwen/qwen3.7-flash` for premium. Both via OpenRouter.

7. **Database:** SQLite for local development. PostgreSQL-ready schema for production.

8. **Email:** Not configured. Team invitations create DB records but don't send emails. Clearly labeled as "invitation created" not "email sent."

9. **File uploads:** Not implemented (text/CSV paste only). Widget images are base64-encoded and displayed but not analyzed by AI.

10. **Omnichannel:** UI shows Facebook, WhatsApp, Telegram, Discord cards. Configuration is saved but no real webhook integration exists. Cards show "Beta" badge.

11. **Billing:** Not implemented (deferred per user request). All features are free.

12. **Retention:** No automatic data deletion. Conversations, messages, and audit logs persist indefinitely until manually deleted.

13. **Voice:** Browser-native Web Speech API for both builder voice input and widget voice input. No server-side Whisper integration.

14. **Real-time updates:** No WebSockets. Conversations use polling/refresh. The notification bell polls every 30 seconds.

15. **Background jobs:** No background job queue. All operations are synchronous within request lifecycle. Long-running operations (batch tests, smart crawl) run within the request with extended timeouts.

## Non-blocking Decisions

- SQLite is acceptable for local development and controlled testing
- In-memory rate limiting is acceptable for single-instance MVP
- No automated tests is acceptable for controlled testing (manual QA performed)
- No Stripe billing is acceptable for free pilot
- No email service is acceptable for internal testing (invitations are DB-only)
