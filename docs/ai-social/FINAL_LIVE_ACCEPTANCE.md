# AI Social Engine final LIVE installation and acceptance

Date: 2026-12-31 UTC. Target: external Supabase `eryvhdthinvdhsbmvwyj`.

## Consolidated status

**LIVE database: INSTALLED. Controlled provider-backed launch: BLOCKED on credentials and authenticated acceptance.**

The latest owner authorization explicitly waived manual backup and Supabase Pro/PITR protection. Those are no longer blockers. A no-object migration asserted `current_user = postgres` and succeeded. The reviewed installer was then submitted exactly once through the authorized migration tool; its generated migration matches the reviewed file byte-for-byte apart from trailing whitespace. SHA-256 remains `556718ca67ed580fc4fd95da7fcf1f2855f6fe635dff834f596571b566ec8fa0`. No privilege escalation, read-only writes, service-role REST DDL or credential exposure occurred.

## LIVE database evidence

- Preflight found no private AI schema or public AI functions; all required existing helper signatures matched and were owned by postgres.
- All nine tables exist: settings, configs, personas, friend_links, consents, runs, drafts, schedules, audit. Every table has RLS enabled, postgres ownership and no table access for anon, authenticated or service_role.
- All six public functions exist with postgres ownership, SECURITY DEFINER and fixed `pg_catalog, public, pg_temp` search paths. Snapshot, command, begin and due allow authenticated only. Finish and scheduled_begin allow service_role only. Anonymous execution is denied for all six.
- Schema USAGE and private-helper execution are denied for anon, authenticated and service_role.
- A subsequent owner-executed verification migration checked the nine/six counts, denied private access, one disabled master row with zero budgets, five disabled feature configurations and no enabled schedules. It exercised anonymous-identity rejection, the audit TRUNCATE guard (expected `ai_audit_immutable`) and inert scheduled_begin. The audit UPDATE/DELETE and TRUNCATE triggers are installed and enabled. Actual row UPDATE/DELETE enforcement remains covered by isolated tests, not populated LIVE audit mutations.
- Configuration-admin guards for master/config/schedule are present in the installed command function. Real caller-role acceptance remains unavailable.
- Nine supporting foreign-key indexes were added in follow-up migrations. Final catalog query reports zero unindexed foreign keys in the new schema.
- No existing user/chat rows were edited and no AI personas, conversations, drafts, schedules or provider runs were created by this pass. No feature was activated.

### Security notice classification

The installer produced nine RLS-without-policy notices and four authenticated SECURITY DEFINER notices. These match the reviewed design: private tables deliberately have no browser policies/grants, and the four public wrappers must be callable as signed-in users while enforcing identity, ownership, consent and admin checks inside the transaction. Adding browser policies or switching to invoker would break or weaken that boundary. Catalog verification and isolated authorization tests passed; these thirteen intentional notices remain visible, not silently suppressed. The 81 unrelated pre-existing notices remain: 12 RLS/no-policy, 3 public definer, 65 authenticated definer and 1 leaked-password-protection notice.

## Provider status and exact missing configuration

**OpenAI: BLOCKED; no authenticated discovery or real generation attempted.** `OPENAI_API_KEY`, `YAARZO_OPENAI_MODELS` and `YAARZO_OPENAI_DEFAULT_MODEL` are unset in the sandbox. No provider key names were found in the connected encrypted secret store. The latter two variables govern the existing article adapter; social generation uses exact administrator-selected model IDs and discovery.

**ScaleMax: BLOCKED; no authenticated discovery or real generation attempted.** `SCALEMAX_API_KEY`, `SCALEMAX_BASE_URL` and `SCALEMAX_DEFAULT_MODEL` are unset in the sandbox. Configure the base as `https://api.scalemax.pro/token/v1`; `gpt-6.1-terra` is an unverified candidate until discovery and generation succeed. The unchanged code defaults to `/v1` if the base variable is absent. There was no provider/model fallback or billing change.

For the Lovable runtime, credentials belong in Project Settings → Secrets, never chat or browser code. For the existing Vercel-hosted runtime, these must be checked/set in the actual Vercel project's Production environment and deployed there. Vercel is not an available workspace connection; its actual environment cannot be inspected here. Absence in the sandbox is not proof of absence in Vercel. Existing server adapters and mocked tests exercise bounded requests, parsing, tokens, errors and timeout handling, but cannot certify a real provider.

## Feature and authenticated acceptance

| Area | Status | Remaining boundary |
| --- | --- | --- |
| AI Friends | IMPLEMENTED; isolated tests pass; storage INSTALLED | No LIVE personas created or real conversation verified; provider and supported admin session unavailable. |
| AI DM | IMPLEMENTED; isolated consent/safety tests pass | Two-person consent, revocation, restricted opt-out, source deduplication and retry safety are not real two-member LIVE acceptance. Automatic replies remain disabled by default. |
| Feed and Poetry | IMPLEMENTED; isolated tests pass; storage INSTALLED | No real generation/draft/review performed. Original authorship, 4,974-character limit and exact-version review remain enforced. No content published. |
| Budgets and quotas | IMPLEMENTED; isolated tests pass; disabled LIVE defaults verified | Real provider accounting and saved admin setup remain unverified. Prices were not invented. |
| Scheduling | INSTALLED; disabled defaults and inert service call LIVE VERIFIED | Scheduled generation not tested with real credentials. No unattended scheduler or automatic publication enabled. |
| Seven SEO agents | Existing regression tests pass | Review pauses, frozen provider and draft-only handoff preserved; no LIVE AI run. |
| Public-facing AI page | Existing published `/ai-social` URL VERIFIED for signed-out member gate | No anonymous persona catalog or new publication claimed. Persona discoverability requires enabled persona setup and member acceptance. |

The supported `lovable auth-session --json --self` command refused because this external Supabase backend's tokens are not signed by Lovable. No alternate identity was impersonated, fake human account created or credential requested. Consequently admin saves, persona lifecycle, actual generation, two-member consent, persistence and review remain blocked for authenticated LIVE acceptance. Persona creation was conditional on successful provider verification in the brief, so it was not performed with privileged SQL as a substitute.

Existing verified URL: https://yaarzo-chat-play-connect.lovable.app/ai-social . This pass did not deploy to Vercel or publish a new app version. Vercel deployment, if needed for that host, requires its owner to deploy the repository revision after configuring provider variables.

## Regression checks in this pass

- Full application suite: **150 files / 1,215 tests passed**.
- Gateway suite: **42 tests passed** using its own test command; no hosted gateway changes.
- Production build: passed after installation and regenerated types.
- Latest platform TypeScript/build entry: **build OK** after the last migration.
- Feature lint: **0 errors / 0 warnings** for AI Social, ScaleMax, AI routes and focused tests.
- Repository lint: **2,883 errors / 29 warnings**, matching the unchanged pre-existing baseline; repository-wide lint still fails.
- Real browser: member `/ai-social` and admin `/admin/ai-social` sign-in gates at 1280×1800, 770×585 and 390×844, no horizontal overflow or page errors. Anonymous scheduler POST returned 401. Existing published `/ai-social` rendered the expected member gate.
- The reported `src/App.tsx` file does not exist in this fixed TanStack structure; no dummy file or unrelated nullable-string change was introduced.

## Files and saved revisions

The migration tool generated four migrations: postgres identity assertion (`20261231121948_*`), unchanged installer (`20261231122238_*`), indexes/disabled-defaults/access/audit verification (`20261231122446_*`) and remaining schedule-owner index (`20261231122802_*`). It regenerated `src/integrations/supabase/types.ts`; these generated files were not hand-edited. Reviewed installer/rollback source remained unchanged. Documentation changes are this report, `IMPLEMENTATION_AND_ACCEPTANCE.md` and `roadmap.md`.

Saved migration revisions already visible in this pass: `225c38a`, `4f1168a`, `b37595c`. Final documentation/index revision is recorded in the closing response.

## Actions requiring owner access

1. Supply/check the real server-side provider variables in the runtime actually used; no keys should be pasted into chat.
2. Sign in through the app's existing administrator account; test provider connections and a bounded generation, configure real prices/budgets, then create clearly labeled AI personas through Manage AI Friends.
3. Complete controlled member/consent and draft-review acceptance with legitimate supported accounts before enabling controlled feature use.
4. If using the Vercel site, deploy through the actual connected repository/project there. No Vercel connection is available here. Keep unattended schedules and automatic publication off.

Installation is complete; none of the remaining work requires a backup/PITR purchase or another installation confirmation.
