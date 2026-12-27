# Skill Library installer authorization correction

## Status
Prepared only, based on application commit `bb3861c`. No connected-database write, installation, AI request, publication, secret change or deployment occurred. The corrected SQL was executed only in disposable in-memory PGlite databases.

## Final input-validation correction (reviewed baseline `1f83fc2`)
The prepared save helper now requires every `sections` and `criteria` element to have JSON type `string` before any text conversion. Numeric, object, boolean, nested-array and null elements are rejected with `skill_contract_invalid`; failed saves append no revision.

The helper matches the existing `skillSchema` string-array contract: sections contain 1–20 headings of 1–160 characters, criteria contain 1–10 entries of 1–240 characters, strings are trimmed with ECMAScript whitespace before checking lengths/duplicates and the normalized arrays are stored in their original order. The installed Zod 4 implementation counts Unicode code points for string limits, matching PostgreSQL `length`; Unicode boundary regressions cover this explicitly. Duplicate normalized entries still raise `skill_contract_duplicates`.

Existing version checks, original checksum preservation, immutable history, administrator boundaries, execution/CMS gates and rollback SQL are unchanged. All seven seeded instruction texts and SHA-256 checksums remain byte-for-byte unchanged from `1f83fc2`.

Focused command: the same six-file command listed below, with `--maxWorkers=2`.

Current result: **6 files / 169 tests passed**, including **65 installer/authorization/rollback tests** and **46 new string-array contract cases**. For both fields, regressions cover valid and normalized strings, maximum counts/lengths, Unicode boundaries, `[123]`, `[{"a":1}]`, `[true]`, `[null]`, nested/mixed arrays, absent/null/non-array inputs, empty/blank strings, duplicates and oversized values. Rejected saves are checked for unchanged revision counts; accepted saves are compared with `skillSchema.parse` output and preserved original checksums.

The first focused run exposed a test assumption that Zod counted UTF-16 units. Inspection of the installed library confirmed Unicode code-point limits; SQL and boundary fixtures were aligned with that actual contract, without changing application validation or weakening its limits. The final focused run passed all 169 tests.

No SQL was sent to the connected database and no standalone installer or rollback was executed there. The existing test harness executes these scripts only inside disposable in-memory PGlite databases; this does not establish hosted administrator or AI acceptance. Connected installation still requires separate authorization.

## Files
- Corrected repeatable installer: `docs/seo-department/SKILL_LIBRARY_PREPARED.sql`.
- Non-destructive rollback: `docs/seo-department/SKILL_LIBRARY_ROLLBACK_PREPARED.sql`.
- Permission/lifecycle tests: `src/test/seo-skill-database.test.ts`.

## Authorization design
The three public Skill Library RPCs are postgres-owned SECURITY DEFINER functions with fixed `pg_catalog, public, pg_temp` search paths and fully qualified application references. Every entry checks the existing `seo_private_require_admin()` before delegating. Authenticated execution is granted only on these three narrow RPCs; anonymous and service-role execution is revoked. A caller's existing `auth.uid()` still determines administrator status even though SQL executes as the function owner.

The existing administrator helper remains non-executable by authenticated callers, matching its connected-database ACL. Neither its definition nor grants change. Private skill helpers run SECURITY INVOKER under the authorized wrapper's owner context and re-check administrator identity. Browser roles receive neither schema usage nor execution privileges on private functions. No unrestricted private-function grants are introduced. Skill table grants allow authenticated/admin-policy reads and service-role reads only; direct browser writes remain denied. Immutable history rejects updates/deletes.

Installation requires the postgres owner and existing Studio dependencies, rejects unexpected schema/table owners and incompatible table columns/primary key, holds the same advisory lock as skill saves/starts, recreates only feature-owned policies/triggers/functions, and seeds seven original version-1 rows with `ON CONFLICT DO NOTHING`. Reapplying does not overwrite later edits or original checksums. Existing Studio tables, functions, ACLs, RLS and lifecycle are not replaced.

The start wrapper delegates to the existing Studio command and freezes the saved seven-skill library plus safeguards version `2026-12-27.1`, instructions, draft-only handoff and independent-review metadata into the same run transaction. Existing execution, task-version, dependency and CMS gates remain authoritative. Creating an isolated run record in these tests never invokes AI.

## Actual permission-model validation
The connected database was inspected using SELECT-only catalog queries. They confirmed the existing admin helper is SECURITY DEFINER, postgres-executable only; the current role checker delegates to `chat_private.has_role(auth.uid(), app_role)` and grants authenticated/service-role execution; Studio command is admin-checked SECURITY DEFINER with authenticated execution; finish-run is service-role-only.

The revised fixture uses protected user-role rows, the same private-role-check delegation, caller UID/role context, explicit live-equivalent ACLs, actual recorded CMS/Studio migrations, and the existing Director governance catalog fixture. It does not use the former permissive admin-helper or begin-run stub. Auth session providers and managed schemas are simulated only inside the disposable database, never modified in the connected project.

Command:
`bun run test src/test/seo-skill-database.test.ts src/test/seo-skill-library.test.ts src/test/seo-skill-server.test.ts src/test/seo-studio-server.test.ts src/test/seo-studio-database.test.ts src/test/seo-content-rules.test.ts --maxWorkers=2`

Result: **6 files / 123 tests passed**, including **19 installer/permission/rollback tests**.

Verified:
- Authorized administrator reads and saves through public RPCs despite being unable to call the protected admin helper directly.
- All three public RPCs reject non-admin authenticated identities and anonymous callers.
- Non-admin authenticated direct reads see no rows under RLS; anonymous reads are denied.
- Private helper/schema access and browser writes remain denied.
- Original instructions/checksums match all seven packaged sources; save preserves checksum and rejects stale versions.
- Owner updates/deletes are rejected by immutable history.
- First installation preserves all existing Studio table grants, RLS policies and command/finish/admin function definitions and ACLs; repeat installation preserves all versions and lifecycle definitions.
- Disabled execution and disabled assigned skills create no run.
- Saved runs retain exact prior skill revisions after later edits and freeze matching safeguards metadata.
- Existing stale-version, incomplete-dependency and unapproved CMS-handoff gates reject requests; other CMS/Director regressions pass.
- Rollback refuses without export confirmation or while skill runs are running/unknown, then removes only feature public entry points and preserves history/run records; reinstallation restores operation.

Initial test failures exposed invalid test assignments: first cross-campaign dependencies, then duplicate objectives. The fixtures were corrected to valid unique same-campaign assignments; no existing gate was weakened.

Latest platform compilation after test changes: `build OK`. No extra full build or production runtime/AI acceptance was attempted.

## Rollback procedure
If an authorized future installation fails before COMMIT, roll back that transaction; no partial installer changes should remain.

For a committed installation:
1. Obtain separate owner authorization and stop initiating skill runs through the application. Do not silently change production execution settings.
2. Inspect any running/unknown skill runs and resolve their genuine outcomes; never guess that an unknown AI request failed.
3. Export and verify skill history and related run inputs/outputs privately. The rollback preserves them but requires explicit export confirmation.
4. In the authorized rollback transaction/session, set `seo_skill.rollback_confirmed` to `history-exported`, then submit the prepared rollback SQL through the established migration mechanism.
5. The script refuses active/unknown skill runs and uses RESTRICT, never CASCADE. It removes only the three skill public RPCs; it retains the version table, RLS, immutable trigger, private schema/helpers and all Studio/CMS data.
6. Verify the public skill RPCs are absent and historical records remain. The application then cannot save/start skill runs. Reapply the corrected installer only after separate authorization to restore the feature without overwriting versions.

Full destructive removal of retained history is deliberately not supplied. No rollback is needed now because nothing was installed.

## Remaining boundaries
Separate owner authorization is required before any connected-database installation. Genuine signed-in administrator saves and hosted AI execution remain unverified. Recheck production dependencies and grants immediately before that authorized installation; existing execution is currently enabled and this request does not alter it. The corrected installer is not a deployment, an AI run, or approval to publish.
