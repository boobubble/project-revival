# Yaarzo system configuration: implementation and hosting

## Open the feature

Sign in with the existing authorized Yaarzo administrator, then open `/admin/integrations`, or Admin → System Health → Integrations & API Configuration. The existing administrator was seeded into `system_config_admins`; later administrators do not automatically gain secret-management access. Only trusted server/deployment tooling may provision the configuration allowlist.

## Delivered

- Eight sections: Supabase, WebSocket, multiplayer, security, runtime, installation, health and audit.
- Existing/new project credential inspection: detected project ID; Auth publishable-key validation; privileged Auth validation; REST access for 12 required tables; schema inspector for RLS, policies, indexes, functions and update triggers. Tests do not retain profile or Auth user rows.
- Existing production Supabase protection: `eryvhdthinvdhsbmvwyj` remains bound to the generated browser/auth/server clients. New project candidates can be inspected, but cannot replace the live installation. Disconnect records a blocked audit action and leaves sessions/data unchanged.
- AES-256-GCM server encryption with a fresh 96-bit IV, authenticated secret name, non-extractable encryption key and encrypted-record-only storage. Saved reads return only name, timestamp, key version and a fixed mask.
- Transactional configuration/version updates and changed-name-only audits. Candidate test actions do not change the current runtime endpoint. Concurrent changes are rejected rather than overwritten.
- Public runtime endpoint `/api/public/runtime` exposes only approved application/gateway/multiplayer fields. The root loader supplies gateway/multiplayer runtime settings to existing hooks; saved configuration applies on page reload. The application name/domain fields are configuration metadata, not automatic replacements for every branding asset or hosting domain.
- Gateway diagnostics can be configured; authentication timeout and reconnection setting are applied. Chat gateway message delivery cannot be activated by this module before the separate protocol is verified; existing Supabase persistence remains intact.
- Resumable installer state, completion checks and secure unlock. No public bootstrap-admin account creation, no database reset, no automatic schema replacement.

## Database changes: executed

Three migrations added five tables (`system_config_admins`, `system_integrations`, `system_runtime_settings`, `system_secret_store`, `system_configuration_audit`), scoped grants, RLS, indexes, update triggers, configuration transaction, public projection and schema inspector. Secret records have no grants to anon or authenticated. Other configuration reads require `system_is_config_admin`, a caller-scoped security-invoker check. The write transaction, schema inspector and runtime projection are executable only by service_role. The public projection is served by the app, not by granting privileged RPC execution to anonymous callers.

All new migration security findings were resolved. The database linter still reports 37 pre-existing findings: nine no-policy informational findings, 27 authenticated security-definer warnings and leaked-password protection disabled. Existing production rules were not rewritten as part of this feature.

## Hosting settings

- Required for encrypted application secrets: `APP_CONFIG_ENCRYPTION_KEY`, 64 hexadecimal characters representing 32 cryptographically random bytes. Configure through Project Settings → Secrets; do not send it in chat. No key was created or hosting secret modified by this feature. Keep it outside the database. Rotation requires decrypting/re-encrypting each existing encrypted value using the old/new keys; do not replace the bootstrap key alone.
- Existing Supabase binding: server `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, plus generated browser public configuration. The existing managed binding was refreshed without rotation; actual privileged Auth and REST checks returned HTTP 200. `YAARZO_SUPABASE_SERVICE_ROLE_KEY` is a legacy fallback, not required when the managed binding works.
- New trusted endpoint hosts: `YAARZO_INTEGRATION_ALLOWED_HOSTS`, a comma-separated hostname list configured in hosting settings. Testing refuses arbitrary hosts, IPs, ports, URL userinfo and redirects. Existing trusted gateway host `ws.yaarzo.com` and build-configured multiplayer hostname are included.
- `VITE_YAARZO_MULTIPLAYER_URL` and `VITE_CHAT_GATEWAY_CHAT_ENABLED` remain build-time fallbacks when there is no runtime row. Changing hosting VITE values requires rebuilding/republishing. Supabase project changes require an independent deployment, not a runtime switch on the live installation.
- `LOVABLE_CRON_SECRET` remains platform-managed. `LOVABLE_CRON_SECRET_PREVIOUS` is listed as not consumed by current code. Application secret rows do not rotate managed hosting cron authentication.
- `CHAT_GATEWAY_TICKET_SECRET` can be read from encrypted application storage, with the existing environment fallback. Share the same value with the separately deployed gateway through its own secure settings. Other saved third-party secrets are available to explicitly integrated server code, not automatically injected into hosting variables.
- `CHAT_ALLOWED_ORIGINS`, `HOST`, `PORT`, `YAARZO_ALLOWED_ORIGINS` belong to the separately deployed external services. Saving allowed origins in Yaarzo does not reconfigure those services.

## Limitations: not a full one-click CodeCanyon installer

- The source ZIP has no complete production schema migration history. A newly created project needs the full Yaarzo schema, trusted initial administrator provisioning and versioned configuration migrations through the target provider's authorized tools. A service-role Data API key is not a general SQL executor; this module does not invent one or claim migrations were applied to a candidate project.
- The live deployment deliberately cannot switch to/disconnect an unrelated database. Independent customer installation still requires setting generated/public and hosting Supabase configuration for that separate deployment.
- Health endpoint success does not verify authenticated WebSocket or Socket.IO behavior. Diagnostics state this explicitly. External gateway origins/guest authentication, multiplayer authentication and cron execution remain externally verifiable requirements.
- No ad-hoc rate limiter was added: the platform has no standard backend rate-limit primitive. Existing CSRF and server-side authorization are preserved. Infrastructure rate limiting must be configured separately; memory-based limits would not be reliable across instances.
- No hosting environment-variable mutation, custom-domain change or live republish occurred for this feature.

## Verification

The actual connection validator passed all four categories on the original live project: Auth/public key, service-role credential, all 12 required tables, and RLS/index/function/trigger readiness. A populated project was detected without fetching profile rows.

Guest access was verified in Chromium: configuration controls are not exposed, sign-in link works, public runtime returns only three approved categories. Authenticated admin browser saves could not be exercised because Lovable cannot mint sessions for this user-managed Supabase; no account password or token was requested. Encryption roundtrip/tampering, masks, role rejection, versioned audit calls, missing schema, invalid credentials, timeout, trusted endpoints and installer completion rules are covered by automated tests. End-to-end encrypted database writes await the hosting encryption key and a signed-in administrator.

Production build passed. Final entire suite passed: 74 test files, 429 tests. The focused configuration/gateway suite passed 32 tests. New module lint has zero errors and one existing-style fast-refresh warning. Whole-repository lint has 4,269 formatting errors and 19 warnings inherited predominantly from the imported source, including generated files; those unrelated files were not mass-reformatted.

## Files

Created: `src/lib/system/{contracts.ts,crypto.server.ts,validation.server.ts,configuration.server.ts,configuration.functions.ts,runtime.functions.ts}`, `src/components/admin/{integrations-settings.tsx,system-runtime.tsx}`, `src/routes/admin/integrations.tsx`, `src/routes/api/public/runtime.ts`, `src/test/system-configuration.test.ts`, three `supabase/migrations/20261221*.sql`, this document.

Modified: `src/routes/__root.tsx`, `src/routes/admin/system.tsx`, `src/components/admin/admin-shell.tsx`, `src/hooks/use-yaarzo-chat.ts`, `src/lib/games/use-multiplayer.ts`, `src/lib/chat/chat.functions.ts`, `src/lib/chat/gateway.ts`, `src/test/chat-gateway.test.ts`, `AGENTS.md`, `roadmap.md`.

Deleted: none. Generated Supabase types were updated by the migration tool, not manually.

The reported `src/App.tsx`/`src/main.tsx` files do not exist in this TanStack project; no substitute entry files were created. Current typechecks, not those unrelated paths, determine the result here.
