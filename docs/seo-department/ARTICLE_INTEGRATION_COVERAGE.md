# Article Generator integration coverage closure

## Scope

Test-only extension of the existing SEO Studio. No application behavior, provider adapters, agent order, database migrations, production data, secrets, execution switch, hosting settings or deployment changed. No real AI request, content approval or publication occurred.

## Added coverage

- `src/test/seo-article-ui.test.tsx`: selects Anthropic through the actual provider control, verifies its model replaces the OpenAI default, and submits the exact topic/provider/model/country/language. No revision, resume or approval request is sent. The jsdom fixture supplies the browser scrolling method required by the actual select control.
- `src/test/seo-article-auth-integration.test.ts`: executes the actual authentication middleware and article server handlers with isolated framework transport, mocked Supabase claims/client responses, in-memory configuration storage and mocked provider HTTP responses. Both providers save through the real audited configuration helper, reload their approved models/default/version through the real provider-status path, and test only approved available catalog IDs. Checks private/no-store headers, actor binding, stale-version rejection, provider isolation, missing/invalid authentication, non-admin denial and explicit replacement consent. External claims verification and database transactions are mocked, not certified.
- `src/test/seo-article-rules.test.ts`: legacy `Review`, normalized `Submitted for Review`, `Under Review`, `Approved` and `Verified` prerequisites all block dependent execution; only `Completed` unblocks it. Reviewed assignments themselves cannot re-run.
- `src/test/seo-article-pipeline.test.ts`: real bounded continuation cannot advance any specialist while prerequisites remain in either review status or Under Review; it sends no execution or approval command.
- `src/test/seo-article-execution.test.ts`: all seven OpenAI specialists retain the complete assigned frozen skill manifest, actual provider/model provenance, independent review requirement and draft-only handoff metadata. Existing Anthropic cases remain. Both providers reject a conflicting frozen model before inference or fallback. The allowed execution RPC sequence includes the existing approved-keyword read.
- `src/test/seo-studio-database.test.ts`: isolated PostgreSQL tests emulate legacy `Review` and normalized `Submitted for Review`, using the existing approval functions unchanged. Both block dependent runs and skipped review, require exact-version Director approval, independent Agent 06 review and verification, reject stale handoff versions, and create only CMS drafts with zero CMS approvals. Dependent execution becomes eligible only after completion. Fixture execution settings are restored; no connected database is used.

## Verification

- Relevant regression suite: **15 files / 247 tests passed**, including 26 added cases.
- Latest platform compilation after source-test formatting: **build OK**.
- Existing coverage also checks missing/disabled skills, immutable revisions, same-campaign dependencies, unknown-run locks, provider request formats and no silent fallback, exact-version approvals, content-change invalidation and draft-only CMS handoff.
- No browser acceptance was repeated: production UI code was unchanged, and the new provider-selection test exercised the actual React controls in jsdom.

## Remaining acceptance gaps

- Supported authenticated live administrator acceptance is still unavailable in this sandbox. These tests do not prove a hosted sign-in or save/reload against the connected database.
- Actual keys, approved model compatibility, provider discovery, native search and inference remain unverified; tests contact no provider.
- Real hosting duration, provider failures on buyer hosting, the complete authenticated UI-to-live-database workflow and live CMS handoff still require separately authorized operational acceptance.
- Isolated review compatibility tests explicitly seed both statuses. They do not replace, deploy or normalize the live finish function; live legacy `Review` remains unchanged.

## Deployment status

Not deployed or published. Stop before production provider configuration, execution-switch changes, database actions or deployment.