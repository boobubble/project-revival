# AI Social Engine final installation and acceptance pass

Date: 2026-12-31 UTC. Target: external Supabase project `eryvhdthinvdhsbmvwyj`.

## Decision

**LIVE installation: BLOCKED / NOT RUN. Controlled LIVE member testing: NOT READY.**

The owner authorized installation, but explicitly required verified postgres execution and a restorable backup/PITR point before any production write. Neither mandatory condition could be established through the available tools. No migration was submitted merely to discover its execution role. Safe source inspection, isolated regression tests, preview access checks, lint and production compilation continued.

## Production preflight evidence

- Reviewed source: `4ae6481b73798c692118b19992198444a54e8101`.
- Installer SHA-256: `556718ca67ed580fc4fd95da7fcf1f2855f6fe635dff834f596571b566ec8fa0`; unchanged by this pass.
- The application client and connected project facts identify `eryvhdthinvdhsbmvwyj`. SQL reports database `postgres`, cluster `main`, PostgreSQL 17.12.
- At `2026-12-31 12:04:30.317697+00`, the query role was `supabase_read_only_user`, with zero `ai_social_private` schemas and zero public `ai_social_%` functions. There is no installation to verify or roll back.
- The `postgres` role exists with database/role creation privileges, but this does not prove the migration runner's execution identity. The migration tool contract and available knowledge do not provide that identity. The installer itself requires `current_user = 'postgres'` before creating anything.
- WAL archiving is on with zero failed archives. Observed WAL was `C/DE0003F8`; last archived segment was `000000010000000C000000DD` at `2026-12-31 12:03:16.339405+00`. These are observations, **not a verified restorable backup or PITR point**.
- Required helper signatures were checked: public `chat_assert_messaging_permission(text,uuid,boolean)`, `chat_send_message(uuid,uuid,uuid,uuid,uuid,text,uuid,jsonb)`, `social_execute(text,jsonb)`, `system_is_config_admin()`, plus private role/restriction/privacy/rate and two-argument DM permission helpers. Owners are postgres; fixed search paths are present. Configuration administration remains an invoker check.
- Live message constraints retain the 40-character sender-name and 2,000-character body limits. The prepared installer is one `BEGIN`/`COMMIT` transaction and changes no existing table definitions. Isolated tests exercise its canonical-storage interfaces using explicitly mocked existing helpers; they are not a restore of the production database.

## Installation and feature status

| Area | Status | Evidence and remaining boundary |
| --- | --- | --- |
| Nine private tables | BLOCKED; NOT INSTALLED | settings, configs, personas, friend_links, consents, runs, drafts, schedules, audit exist only in prepared SQL and isolated tests. |
| Six public RPCs | BLOCKED; NOT INSTALLED | snapshot, command, begin, finish, due, scheduled_begin are absent on LIVE. |
| RLS, grants, audit and administration | IMPLEMENTED; TESTED in isolation | Browser/private access denial, service-only completion, immutable audit, configuration-admin master/schedule checks and rollback guard pass isolated tests. No LIVE AI object exists. |
| AI Friends | IMPLEMENTED; TESTED in isolation | Persona lifecycle, canonical continuity, bounded long-name labels, permissions and failure handling. No authenticated hosted generation. |
| Two-person DM consent | IMPLEMENTED; TESTED in isolation | One-sided consent denial, revocation, restricted-member opt-out, source deduplication and manual failed-delivery retry. No real two-member acceptance. |
| Feed and poetry | IMPLEMENTED; TESTED in isolation | Variations, editing, member authorship, 4,974-character draft limit, exact-version review and separate explicit publication. No LIVE draft/publication. |
| Budgets, quotas and accounting | IMPLEMENTED; TESTED in isolation | Global/feature daily/monthly reservations, member request quotas, actual tokens, unknown-outcome retention and definite-error release. Real prices/usage remain unverified. |
| Scheduling | IMPLEMENTED; TESTED in isolation; NOT ACTIVATED | Disabled defaults, one-job claim, draft-only completion; anonymous preview endpoint returns HTTP 401. No scheduler or unattended publishing activated. |
| Navigation and access screens | TESTED in preview | Signed-out member/admin states checked at 1280×1800, 770×585 and 390×844. No administrator/member session was available. |
| Seven SEO agents | IMPLEMENTED; TESTED | Full regression includes ordered dependency, frozen-provider, review-pause and draft-only handoff checks. No live agent execution. |

## Provider and hosting evidence

Vercel is not connected through the available workspace connections, and no Vercel API credential is set in this sandbox. Therefore actual Vercel production environment values **could not be inspected**. Absence in the Lovable inventory is not evidence that Vercel lacks credentials.

The sandbox does not have `OPENAI_API_KEY`, `SCALEMAX_API_KEY`, `SCALEMAX_BASE_URL` or `SCALEMAX_DEFAULT_MODEL`. Read-only queries found no matching OpenAI/Anthropic article integration rows and no `OPENAI_API_KEY`, `SCALEMAX_API_KEY` or `ANTHROPIC_API_KEY` names in the connected encrypted secret store. No ciphertext or key value was read or displayed.

- **OpenAI connection/generation: BLOCKED / NOT TESTED LIVE.** The social adapter discovers `/models` using server-side authentication and requires the exact administrator-configured model before generation. The independent article adapter remains unchanged. Check `OPENAI_API_KEY` in the actual Vercel Production environment and the administrator's saved model selection.
- **ScaleMax connection/generation: BLOCKED / NOT TESTED LIVE.** The adapter allows the owner-selected `SCALEMAX_BASE_URL=https://api.scalemax.pro/token/v1`. Verify `SCALEMAX_API_KEY` and `SCALEMAX_DEFAULT_MODEL` in Vercel Production. `gpt-6.1-terra` remains a candidate, not a live-verified model. Without the base setting, code uses `/v1`; this pass did not change that default or any environment setting.
- Both providers' mocked regression cases exercise authentication, exact catalogs, parsing, usage, bounded requests, timeouts and failures. No real discovery, generation, provider fallback, billing or account change occurred.

The supported sign-in command explicitly refused to mint a session for this user-managed Supabase backend. No account was impersonated or created. Authenticated provider testing, configuration persistence, member continuity, multilingual moderation, two-member DM and hosted approval remain unverified.

## Regression and changes

The complete suite passed **150 files / 1,215 tests**, both before and after the formatting-only correction. Production build and explicit TypeScript checking passed; the latest post-correction platform compilation reports `build OK`. The preview checks also passed again after correction.

The untouched reviewed source produced **2,896 lint errors / 29 warnings**, including **13 feature-specific formatting errors / 0 warnings**. After correction, repository lint reports **2,883 errors / 29 warnings** and AI Social/ScaleMax files report **0 errors / 0 warnings**. Repository-wide lint therefore still fails on pre-existing findings; only the 13 feature formatting findings were corrected. This supersedes the older acceptance document's stale baseline count. The installer and rollback SQL were not edited.

Changes in this pass are limited to this report, the current roadmap, the acceptance document's verification counts, and formatting in `src/components/ai-social/dm-assistant.tsx`, `src/lib/ai-social/social.server.ts`, `src/test/ai-social-database.test.ts`, `src/test/ai-social-dm.test.tsx`. No behavior or architecture changed. The quoted `src/pages/Index.tsx` diagnostic does not identify an existing file in this TanStack project; no substitute page was created.

## Precise remaining actions

1. Establish the actual authorized migration execution identity and privileges, using an independently verified postgres execution path. Do not substitute the read-only role or service-role REST for DDL.
2. In the target project's **Database → Backups**, confirm an available restorable backup/PITR recovery timestamp and its applicable recovery window before installation. If restore validation is needed, use an isolated destination; never restore over LIVE merely for acceptance. Official references: https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/clone-project.
3. Once both mandatory checks are verified, submit the exact unchanged installer through the authorized migration mechanism once. Verify all objects/permissions and disabled defaults before any member/provider acceptance. Rollback still requires separate authorization.
4. Inspect the actual Vercel Production settings without sharing key values; verify the provider variables/model choices above and real prices. With an authorized administrator session and installed contracts, perform bounded independent provider smoke tests and real two-member/moderation/review acceptance.

No connected-database SQL, production data mutation, provider request, credential change, scheduler activation, public publication or deployment occurred. Installation authority is present; missing evidence/access, not routine confirmation, blocks the remaining operations.