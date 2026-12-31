# AI Social Engine implementation and acceptance

## Production boundary

Current LIVE evidence is in `FINAL_LIVE_ACCEPTANCE.md`: the owner waived backup/PITR protection, the postgres migration path passed, and the reviewed installer is now INSTALLED with private permissions and disabled defaults verified. Real provider generation and authenticated member/admin acceptance remain blocked on credentials and a supported session. That report supersedes historical prepared-only, authorization and lint-count statements below.

This is an application implementation plus a **prepared, isolated-development installer**. No connected database SQL, production secret/environment change, production AI request, automated feed publication, deployment or gateway activation was performed. Existing Yaarzo-owned chat remains canonical; discontinued Grupo PHP/CodyChat was not reintroduced.

The new screens explicitly report unavailable contracts instead of substituting demo data. The prepared installer must not be run against LIVE without separate authorization. It creates private AI records only and starts the master switch and every feature off.

## Delivered application paths

- `/ai-social`: member AI Friends, canonical conversation history, language/personality choice, poetry variations, saved draft editing/copy, review submissions and own monthly usage.
- `/admin/ai-social`: master switch, global budgets, independent friends/DM/feed/poetry/SEO provider and model configuration, prices/output/request quotas, persona creation/edit/deactivation, scheduled feed drafts, reviewed content, aggregate tokens/costs and safe error codes.
- Existing DM screen: persisted processing consent, opt-out, explicit automatic-reply preference, language selection and manual suggestions. Both conversation members must explicitly consent before DM context is sent; a one-sided opt-in never sends the other member's messages and disables context-based assistance. Consent is rechecked at request start and before delivery, revocation excludes that member immediately, and restricted members can still opt out. Automatic replies run only while an opted-in conversation is open. Deleted/blocked/unauthorized/AI-generated and stale source messages cannot trigger delivery. Source uniqueness is durable across tabs; failed delivery can be retried manually with a fresh request ID.
- Existing chat navigation and feed composer link to the member AI workspace; Admin navigation links to AI Social Engine.
- `/api/public/ai-social-schedules`: POST-only scheduler handler, exact hosting-secret verification, at most one claimed due task per invocation, no private content returned, no publication. No actual scheduler was activated.
- Existing SEO Article Generator: ScaleMax appears separately; execution requires explicit AI Social Engine SEO settings and the original administrator/configuration permissions. Original OpenAI/Anthropic request formats and native search remain unchanged. ScaleMax extends the existing seven-agent run, frozen selection, dependency review and draft-only handoff. ScaleMax does not advertise native research; unavailable evidence still blocks original acceptance gates.

## Durable storage and authority

`AI_SOCIAL_PREPARED.sql` creates `ai_social_private` tables: settings, configs, personas, friend_links, consents, runs, drafts, schedules and audit. Private schema access is revoked from browser roles and `service_role`; every table enables RLS and no private table grants are given to `service_role`. Browser RPCs are postgres-owned SECURITY DEFINER boundaries with fixed search paths, verified account/administrator checks, exact-version writes and no browser table-write grants. Only the service role can finish a run or start a scheduled service job. Audit update/delete/truncate triggers make the audit immutable. The installer is one-shot and rejects an existing private schema; `AI_SOCIAL_ROLLBACK.sql` provides guarded, non-destructive disable-and-preserve rollback.

Personas are explicitly AI metadata, not login accounts or a duplicate user table. AI friend links point to existing `chat_conversations` and `chat_conversation_members`; messages remain in `chat_messages`. User-initiated friend messages use existing messaging permissions and message-rate triggers. AI persona messages are clearly labeled system messages with no impersonated human sender. DM assistance uses canonical `chat_send_message`; feed sharing uses `social_execute` only after exact-version approval and a separate human Share click.

Reservations are serialized across features. Per-feature/global daily and monthly micro-USD budgets and per-user daily requests are checked before provider calls. Conservative reservations assume up to 150,000 input tokens plus the configured maximum output. Missing token usage and unknown provider outcomes retain reservations. Definite pre-generation rejection releases reserved cost; failed requests still count toward user quotas. Friend/DM delivery exceptions resolve as retryable `failed` runs with measured provider cost retained, so they cannot remain stuck as permanently running reservations; no automatic replay is introduced. Measured token cost is ceiling-rounded using administrator-supplied prices, not invented provider pricing.

AI uses the existing `chat_private.hit_rate_limit` message policy with separate actor/feature buckets. No new ad-hoc rate-limiter infrastructure or threshold was introduced. The existing chat policy is the administrator-controlled rate source; AI-specific daily requests and budgets are additional controls.

Completion rechecks activation, configuration version, member restrictions, messaging permissions, membership, privacy, source freshness, persona activation and current consent from both DM participants. Edits revoke draft approval; publication requires the exact approved version. Draft bodies are capped at 4,974 characters so the AI review label fits the existing 5,000-character destination limit. Publishing calls canonical `social_execute` as the original member within a narrow, restored JWT-subject scope; the administrator remains the audit actor and cannot choose an arbitrary author. Normalized-content fingerprints suppress repeated feed/poetry drafts.

## Provider implementation

New social adapters are independent from original article adapters. OpenAI and ScaleMax use Chat Completions; Anthropic uses Messages. Every generation first discovers exact key-specific model IDs. Request destinations are server-owned, requests time out, redirects are rejected, provider errors expose categories rather than raw bodies, and no automatic retry or provider/model fallback occurs.

ScaleMax default API-credit base: `https://api.scalemax.pro/v1`. Server configuration also permits the documented `https://api.scalemax.pro/token/v1` surface, never arbitrary hosts or browser-supplied URLs.

- Discovery: `GET /models` with server Bearer authentication.
- Generation: `POST /chat/completions`, selected exact model, system/user messages, bounded `max_tokens`, non-streaming JSON output validation.
- Streaming host adapter: same endpoint with SSE and `stream_options.include_usage`; split UTF-8 chunks, usage, `[DONE]` and premature termination are handled. The user-facing app deliberately buffers output until safety checks pass; it never sends unmoderated deltas to a conversation or feed.
- SEO: separately gated structured Chat Completions; token accounting stays in AI runs and deliverable validation stays in original Studio runs.

Provider documentation consulted: https://docs.scalemax.pro/docs/api-reference, https://docs.scalemax.pro/docs/chat-completions, https://docs.scalemax.pro/docs/openai-compatibility, https://docs.scalemax.pro/docs/streaming.

**Live ScaleMax status:** no authenticated request was made. No model ID was verified live. `gpt-6.1-terra` is an unverified candidate, not an asserted available model. No provider key was added. Public documentation is compatibility evidence, not live acceptance.

## Moderation limits

Bounded authorized context, untrusted-input instructions, prohibited-input checks, provider safety classification, output length/format checks and AI labels are defense-in-depth, not a guarantee against prompt injection or multilingual harmful content. Generated feed/poetry content requires human review. Automatic DM production activation additionally requires real provider, moderation and consent-revocation acceptance; do not treat isolated fixtures as certification. Provider data-retention/training terms were not established by this implementation; verify the provider's current terms before sending confidential conversations.

## Manual configuration and activation (not performed)

1. Authorize a disposable development Supabase database installation; inspect prerequisite existing chat/social helpers and installer ownership. Apply the prepared SQL once as postgres; it is intentionally not idempotent and no LIVE use is authorized here. Review `PRODUCTION_DATABASE_SECURITY_AUDIT.md` for foreign-key lock precautions and the separately authorized LIVE/rollback steps.
2. Set third-party credentials through secure hosting settings, not a committed environment file:
   - `SCALEMAX_API_KEY` — real ScaleMax API-credit key for the default base.
   - `SCALEMAX_BASE_URL=https://api.scalemax.pro/v1`.
   - `SCALEMAX_DEFAULT_MODEL=gpt-6.1-terra` — candidate only; replace with the exact authenticated catalog ID if unavailable.
   - Optional independent adapters: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`.
   - Existing hosting/database values remain unchanged. Scheduler verification uses the existing `LOVABLE_CRON_SECRET`; no new secret was generated.
3. Sign in as configuration administrator, test each provider, verify exact model availability and pricing, then save separate model/output/quota/budget settings for each feature. Set global budgets. Enable only development features needed for acceptance.
4. Test two real members: opt-in/out, blocking, moderation restrictions, deleted messages, source deduplication, concurrent tabs, in-flight revocation and cost accounting. Verify a real AI friend continuation, all four languages, feed editing/reapproval/share and exact-version SEO gates.
5. If later separately authorized, configure a trusted scheduler to POST the protected endpoint, at most hourly (24 invocations per day). Scheduled work creates drafts only. Endpoint existence is not scheduler activation.
6. Production credentials, SQL installation, publication/deployment and automation activation each remain separately authorized owner actions. No automatic production activation is included.

## Authorized correction revision

The follow-up correction adds both-party DM consent and revocation enforcement, restricted-member opt-out, bounded AI Friend sender labels, retryable failed delivery with measured-cost accounting, original-member authorship on admin publication, 4,974-character edited-draft support, immutable audit triggers, least-privileged service access, configuration-admin master/schedule checks and a guarded rollback script. The prepared installer remains uninstalled on the connected database. See `PRODUCTION_DATABASE_SECURITY_AUDIT.md` for the complete control matrix and installation/rollback boundaries.

## Verification

New tests cover provider authentication/catalogs/generation/errors/timeouts/streaming, consent and malformed inputs, caller-bound service completion, isolated SQL budget/quotas/visibility/review/DM/friend/schedule rules, and real UI controls with mocked services. Browser checks exercise the actual signed-out member/admin gates and scheduler denial; signed-in UI fixtures are explicitly isolated.

Focused new-feature checks passed: 23 isolated database cases, 21 provider cases, 9 input/accounting/scheduler-auth cases, 11 server-boundary cases, 11 member/admin UI cases and 8 DM UI cases (83 cases across 6 files). The separate ScaleMax SEO checks also pass. The production bundle passed. Actual browser checks passed for member gates at 1280×1800, 770×585 and 390×844, administrator navigation/sign-in denial and anonymous scheduler HTTP 401.

The complete regression run passed **150 files / 1,215 tests**. The final focused correction run passed **83 cases across 6 files**, including all 23 current isolated database checks and the new consent, retry, privilege and rollback cases. Production build and the latest platform typecheck passed. Actual-component isolated browser checks passed for consent-controlled poetry generation at desktop/tablet/phone sizes, exact-version draft editing and independent provider/model saves. They are not authenticated live acceptance.

Current final-pass lint: AI Social/ScaleMax files pass with **0 errors / 0 warnings**. Repository-wide lint still fails with **2,883 errors / 29 warnings**, compared with **2,896 errors / 29 warnings** on the untouched reviewed `4ae6481` source. Thirteen feature-specific formatting findings were corrected; unrelated repository findings were not hidden or broadly reformatted. Changed-file whitespace checks passed.

Unverified: an authenticated live ScaleMax endpoint/model/stream, actual provider pricing, hosted administrator/member saves and AI completion, development-host installation, production duration limits, multilingual moderation acceptance and configured external scheduling. No connected migration, secret change, production call or deployment occurred.

## Files changed

- `AGENTS.md`
- `docs/ai-social/AI_SOCIAL_PREPARED.sql`
- `docs/ai-social/AI_SOCIAL_ROLLBACK.sql`
- `docs/ai-social/PRODUCTION_DATABASE_SECURITY_AUDIT.md`
- `docs/ai-social/IMPLEMENTATION_AND_ACCEPTANCE.md`
- `roadmap.md`
- `src/components/admin/admin-shell.tsx`
- `src/components/ai-social/dm-assistant.tsx`
- `src/components/ai-social/workspace.tsx`
- `src/components/chat/yaarzo-screen.tsx`
- `src/components/seo-studio/article-generator.tsx`
- `src/components/social/admin-workspace.tsx`
- `src/components/social/feed-composer.tsx`
- `src/lib/ai-social/contracts.ts`
- `src/lib/ai-social/providers.server.ts`
- `src/lib/ai-social/scheduler-auth.server.ts`
- `src/lib/ai-social/social.functions.ts`
- `src/lib/ai-social/social.server.ts`
- `src/lib/seo-studio/article.ts`
- `src/lib/seo-studio/providers.server.ts`
- `src/lib/seo-studio/scalemax.server.ts`
- `src/lib/seo-studio/studio.server.ts`
- `src/lib/system/article-provider.server.ts`
- `src/routeTree.gen.ts`
- `src/routes/admin/$section.tsx`
- `src/routes/ai-social.tsx`
- `src/routes/api/public/ai-social-schedules.ts`
- `src/test/admin-workflows.test.tsx`
- `src/test/ai-social-database.test.ts`
- `src/test/ai-social-dm.test.tsx`
- `src/test/ai-social-providers.test.ts`
- `src/test/ai-social-rules.test.ts`
- `src/test/ai-social-server.test.ts`
- `src/test/ai-social-ui.test.tsx`
- `src/test/seo-admin-ui.test.tsx`
- `src/test/seo-article-providers.test.ts`
- `src/test/seo-scalemax.test.ts`
