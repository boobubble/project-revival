# SEO Department and SEO Studio — Implementation and Acceptance

## Scope

The owner explicitly selected BOTH reusable department documents and an integrated admin workspace. The uploaded brief ends at the dashboard list item “Completed”; no later requirements were available. This delivery implements the listed fourteen sections and preserves the existing dark-neon admin system. SEO Studio is a peer of Leaderboard, at `/admin/seo-studio`.

## Shared operating system

`src/lib/seo-studio/governance.ts` is the shared source for seven specialist responsibilities, input/output contracts, runtime instructions and exported official operating documents. `docs/seo-department` contains the framework, seven agent instructions, JSON input/output schemas, task/research/handoff/review/report templates and shared-register CSV header. Download documents from Operating framework, Department Settings or the reusable ZIP.

## Persistence and permissions

Six additive tables: seo_studio_campaigns, seo_studio_tasks, seo_studio_runs, seo_studio_records, seo_studio_decisions, seo_studio_settings. No existing CMS table, approval guard or public-content read is replaced. RLS is enabled on all six; anonymous access and authenticated direct writes are revoked. Narrow authenticated command and snapshot functions immediately call the existing platform-admin guard. The central registry is SECURITY INVOKER with administrator-only RLS. Internal dispatch and completion functions are not callable by browser users. Finishing AI runs is service-role-only.

The database linter flags two intentionally authenticated SECURITY DEFINER functions: seo_studio_command and seo_studio_snapshot. They are required admin RPC entry points, not general member capabilities. Explicit admin checks, strict fixed-action dispatch, fixed search_path, private tables and anonymous revocation are verified in embedded PostgreSQL tests and live catalogue checks. No security finding is ignored or marked fixed by this work. The other 76 security notices predate this change and remain untouched, including leaked-password protection disabled.

## Workspace behavior

Campaign creation and explicit status changes retain change reasons. Assign seven-agent pipeline atomically creates tasks 02/03 → 04 → 05 → 07 → 06 → 01, with dependencies and acceptance criteria; it never executes AI. Individual tasks support supplied evidence, dependency selection, deliverable revisions, independent reviews, Director decisions and verified completion. High-priority P0/P1 tasks require independent review before approval. Completed work requires approved exact version, completed dependencies and documented acceptance verification. New deliverables invalidate earlier approval.

Central registers version keyword, competitor, URL, brief, audit, knowledge, performance, site plan and Site Kit records by registry key/country/language. Cross-campaign latest ownership is visible; historical research and decisions cannot be overwritten. Site Kit, current-page JSON, task CSV, decision CSV and operating documents download in the browser. Current data exports are explicitly bounded to the current page (up to 50 of each list), not represented as full-history exports. Older pages can be exported individually.

Writer handoff requires Director approval on the current task version and creates one draft in the EXISTING CMS, idempotently. Metadata, headings, FAQs and all prose can be included in the complete deliverable; the handoff initially preserves writer Markdown as paragraph blocks. The CMS editor is where administrators refine structured headings/metadata/links before its existing exact-revision review. Studio approval does not approve or publish CMS content.

## AI execution and evidence

Gateway SDK @lovable.dev/ai-gateway, authenticated workspace model discovery, generated Responses model contracts, openai/gpt-6.1-sol, low reasoning and strict JSON schema. Every run starts through an explicit administrator click after the owner execution switch is enabled and dependencies complete. Inputs and run ID are stored before inference. There is no scheduler, automatic replay or inference on page load. Unknown/interrupted runs remain locked for log investigation. Model output goes to Review, never Approved/Completed. Generated fact/third-party labels are demoted to unverified assumptions until human evidence review.

These agents operate on supplied evidence. They do not have live web crawling, Search Console, keyword-provider or competitor-measurement tools at runtime, and never claim otherwise. Technical Audits records and specialist recommendations are not automatic code remediation. External research-provider integrations and scheduled reporting are not implemented or implied.

## Verification

- New embedded PostgreSQL tests cover anonymous/member denial, browser-write revocation, off-by-default execution, required owner instruction, market validation, duplicate tasks, dependencies, Director authority, independent review, exact-version invalidation, completion verification, immutable records, deduplicated runs, unknown outcomes, draft-only CMS handoff and atomic seven-agent assignment.
- Server tests use mocked Gateway streams to exercise complete/partial/invalid results and no replay; no live AI inference was run because SEO execution must remain off during setup.
- Administrator UI tests use mocked sessions/server results, cover all fourteen sections, explicit campaign submission and disabled execution/draft handoff.
- Chromium on localhost verifies real sidebar placement, fourteen navigation links, signed-out admin gate, actual operating-framework download, template delivery and existing CMS signed-out behavior; no JavaScript page errors.
- Live catalogue verifies six tables protected, no anonymous grants/direct browser writes, private helper access revoked, execution false, campaigns zero.

## Live acceptance limit

Lovable cannot mint a session for this user-managed Supabase project. Real signed-in admin campaign save, AI run, review, Site Kit download and CMS handoff were not exercised in the running app. Existing account sign-in is required to perform those checks; do not paste credentials. Execution remains off, no live campaigns/tasks/content were created and nothing was published, deployed to the VPS or changed in chat services.

## Rollback and protected functionality

Disable execution first. Remove the SEO Studio navigation/integration if reverting UI; retain exported campaign/run/decision history and any CMS drafts. Do not drop Studio tables or delete audit history without a separately controlled data-retention decision. Existing chat, games, branding, account handling, CMS publication/media guards and canonical/robots behavior remain outside this task.

## Final check results

Full regression: 96 test files, 691 tests passed. Changed Studio files lint clean. Latest platform build: build OK. Real anonymous calls to snapshot/command/registry/run-completion and all six tables: 10/10 denied. Chromium operating-framework download: 22,336 characters, correct seven-role framework; fourteen links and existing CMS signed-out route checked. Reusable ZIP integrity: 12 entries, 21,852 bytes. No live AI inference or live administrator workflow exercised.
