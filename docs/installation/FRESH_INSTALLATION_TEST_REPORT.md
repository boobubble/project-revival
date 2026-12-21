# Fresh installation test report

## Not a completed fresh Supabase installation

No isolated authorized customer Supabase project or scoped Management token was available. LIVE was queried read-only and was not a migration test target. No actual customer migrations, storage configuration, hosted signup, role provisioning, encrypted-secret round-trip, installer completion/locking or core social/chat/notification workflows were exercised against a fresh Supabase project.

## Tests actually exercised

- Real embedded PostgreSQL (PGlite), not mocks: private migration ledger RLS/access, fixture installation, duplicate prevention, transactional DDL rollback, safe SQLSTATE errors, same-version retry, database checksum conflict, dependency conflict and preservation of untracked tables.
- Real embedded PostgreSQL structural baseline: all 54 table definitions execute with 369 columns and RLS enabled. A synthetic empty Auth-reference table supports parsing only; it is not Supabase Auth and no Auth account rows were created.
- Unit tests: package checksum consistency, ordering, duplicate/unknown history, failed/interrupted planning, locks, independent binding, LIVE denial, incomplete-package denial, schema contracts/policies/indexes/trigger checks.
- First-admin access tests: real server authorization helper with controlled Auth responses rejects missing/error/anonymous/different/unconfirmed/ordinary/production identities; only the confirmed hosting-bound owner is accepted. Role writes are blocked while package is incomplete.
- UI tests: invalid password confirmation never sends signup; confirmation-required signup never calls role/bootstrap or migration actions; credentials are cleared; missing customer configuration hides signup.
- Existing persistent-host key tests verify private permissions, no public storage/symlinks, key preservation and loading after another Node process.
- LIVE browser: /install redirects to protected configuration settings; guests see sign-in gate; account sign-in and homepage remain accessible.

## Still required before CodeCanyon readiness

Supply verified safe social_flag/social_execute definitions and resolve source RPCs absent from LIVE. Finish platform/bucket/realtime/grant verification. Run full end-to-end installation on an explicitly authorized fresh customer Supabase project, including email confirmation, first-admin authorization, restart persistence, cross-session concurrency, RLS under real user sessions, social/chat/notifications and final lock/reconfiguration.

No one-click or production-ready CodeCanyon installation claim is made.

## Latest project checks

517 tests across 82 files passed. Changed-feature lint passed. Latest TypeScript entry reports build OK. Production build passed. No fresh Supabase end-to-end result is implied by these checks.
