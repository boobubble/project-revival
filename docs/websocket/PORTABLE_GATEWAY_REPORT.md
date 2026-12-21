# Yaarzo portable WebSocket implementation report

Date: 2026-12-21 UTC
Verdict: **SOURCE TESTED FOR SINGLE-INSTANCE CONTROLLED INSTALLATION. NOT VPS-HOSTED ACCEPTANCE.**

## Delivered
- Environment-only standalone Node gateway configuration: bind host/port, installation Supabase, exact app origins, CHAT_PATH and JWKS/online legacy JWT mode. No Yaarzo domain or project ID in the runtime binding.
- Existing authorized room/DM messaging, typing, durable device receipts, separate read cursors, multi-tab leases, bounded replay, per-message deduplication and same-ID fallback remain in place.
- Real protocol-3 read-only diagnostic authentication. Unlike chat authentication it creates no device leases, writes no messages and does not change configuration/activation.
- Admin WebSocket Setup at `/admin/integrations?tab=websocket`: domain suggestion, editable existing endpoint/health/origin fields, real Connect / Reconnect, session-only last success, accurate error/activation status, secret-free environment and gateway package downloads.
- Server diagnostic function checks authenticated configuration-admin privileges and approved-host health BEFORE the browser sends its own account token. It performs no configuration/audit writes. Existing explicitly clicked Save/Test configuration actions remain separate.
- Independent builds no longer default to the Yaarzo gateway; explicit build `VITE_YAARZO_CHAT_GATEWAY_URL` or approved runtime endpoint is required. Current production's existing endpoint remains unchanged. The diagnostic-only connection helper now accepts an installation endpoint too.
- Dockerfile, restricted Compose configuration, new community-chat systemd unit, real configuration generator, opt-in Linux installer, startup/readiness rollback, rollback/uninstall scripts and five operator guides.

## Architecture
```text
HTTPS App / configuration-admin Setup
   | trusted-host HTTPS check + own-token read-only WebSocket diagnostic
   v
Installation-specific WSS hostname + Nginx TLS
   v
Dedicated single Node gateway (systemd OR Docker)
   | JWT verification + online account check
   | target/fanout permissions and canonical idempotent persistence
   v
Installation Supabase (chat history, durable receipts/read pointers/leases)

App ---- Supabase Realtime and same-client-ID send fallback
Multiplayer ---- independent Socket.IO process
```

## Verification executed
- **539 application tests / 86 files passed.** Includes new endpoint/domain/probe tests and Admin UI failure/success tests; UI tests use mocked health/session/probe and are not hosted acceptance.
- **29 gateway tests passed from a clean staged package with frozen dependencies** (34 in the current package after SQL revision 2 added 5 database scenarios). Real local WebSocket clients and signed JWTs exercise room/DM authorization, forbidden actors, blocks, multi-session presence, typing expiry, receipt durability/restart replay, future read rejection, origin rejection, invalid tokens, lost acknowledgment/same-ID fallback, dependency readiness, read-only diagnostic, existing flood/per-IP guards and graceful close. Disposable PGlite PostgreSQL exercises the additive SQL and RLS/grants. Socket permission/Auth responses are fixtures, not LIVE Supabase.
- Domain-independent configurations and generated Nginx were exercised for `yaarzo.com`, `example.com`, `community.example.net`, a custom port and a custom path. Unsafe config and literal-env injection/duplicates rejected.
- TypeScript platform checks: build OK after source changes. Changed web-source lint passed. Node syntax and Bash syntax checks passed. `systemd-analyze verify` accepted the new unit; sandbox unrelated system-target permission warnings are not a gateway failure.
- Browser: guest Admin protection, account navigation, homepage and runtime activation-OFF passed with no page exceptions. A test link using the exact same-origin Admin ZIP target triggered a real browser download; every SHA256SUMS entry verified. The link was injected only by the test, not by bypassing Admin access. Existing unrelated 404 resource console errors remain; they did not come from the download. No signed-in account could be minted for this user-managed Supabase; authenticated Admin/browser and A/B/C hosted messaging were unavailable.
- Docker CLI/daemon unavailable: Docker image build/container startup NOT tested. Systemd service start, root installer apply and real Nginx/TLS startup NOT tested; they require an authorized disposable Linux/Docker host.

## Current Yaarzo VPS requirements (supplied infrastructure, not independently inspected)
The supplied existing service is `yaarzo-ws.service` on 3001, with secure source intended at `/opt/yaarzo-ws/server-secure.js` on 3002. This task did not inspect those remote files or restart that service. Do not overwrite it with this package.

For a later explicitly authorized deployment:
1. Inspect real service names, Node executable/version, current source hashes, Nginx TLS server, occupied ports and multiplayer locations. Keep existing 3001 consumers and multiplayer independent.
2. Place the dedicated gateway in a separate release directory/service. Generic installer intentionally uses `community-chat.service` under `/opt/community-chat`; alternatively reconcile the earlier prepared Yaarzo-specific dedicated unit. Do not mix installation roots/units.
3. Supply this installation's Supabase URL, publishable key and service-role key in a protected HOST environment file (never frontend). Use the existing Yaarzo Supabase only when this later deployment is explicitly approved. Exact allowed app origins, bind 127.0.0.1, chosen unused port and configured path are mandatory.
4. Receipt/presence SQL is still PREPARED ONLY, unapplied to LIVE. First verify the additive prerequisite and PostgREST/JWT contracts on a separately authorized isolated Supabase. No installer runs it.
5. Preserve current `wss://ws.yaarzo.com` infrastructure. Reconcile `/chat`, legacy `/secure-test`, and dedicated health/readiness proxy routes without replacing the public root or multiplayer locations. DNS/TLS and `nginx -t` precede any authorized reload.
6. Run hosted A/B/C room/DM privacy, multi-tab, receipt/read, reconnect/offline replay, gateway-failure fallback and load tests. Only separate approval after acceptance may change production activation.

## Limits and blockers
- This is NOT remote one-click provisioning from the Admin panel. The panel prepares files and verifies a real connection. Arbitrary Linux provisioning needs an authorized server-side installer execution, host credentials/access, DNS/TLS and supported persistent Node hosting; those were not supplied or used.
- Ordinary shared/PHP hosting cannot be assumed to run a long-lived gateway; use a separate VPS/container WSS host.
- Last successful diagnostic connection is session-only, not persisted acceptance. No LIVE writes were made to add a permanent record.
- Existing rate/connection guards are single-process local defenses, not a new standard/distributed limiter. No new ad-hoc backend limiter was introduced. Proxy peer topology and production load remain acceptance requirements.
- Multi-replica fanout, global quotas, cross-tab native-notification deduplication and friend-wide notifications are outside this single-instance package. Guests remain disabled.
- Full buyer application baseline installation retains prior missing-definition/independent-target blockers. The gateway package does not include the entire application schema.
- No LIVE schema/data/RLS/secret/Storage changes, migrations, VPS deployment/restart, Nginx edits, publishing or production flag changes occurred.

## Source inventory
Gateway runtime: `services/chat-gateway/{server-secure,configuration,authentication,delivery,protocol}.js`.
Package: `package.json`, `package-lock.json`, `.env.example`, `.dockerignore`, `Dockerfile`, `compose.yaml`, `deploy/community-chat.service`, `scripts/{configure.mjs,install.sh,rollback.sh,uninstall.sh}`, guides and local tests. The current npm/Node 22 compatibility evidence is in `NPM_INSTALLER_TEST_REPORT.md`; Bun is not required. Original Yaarzo proxy/unit templates remain unchanged.
Admin/client: `src/components/admin/websocket-setup.tsx`, `integrations-settings.tsx`, `src/lib/system/websocket-setup.ts`, `websocket-setup.functions.ts`, `validation.server.ts`, `src/lib/chat/gateway.ts`, `src/hooks/use-yaarzo-chat.ts` and new/updated tests.
The refreshed VPS manifest records source fingerprints; ZIP includes a full SHA256SUMS list, excludes dependencies/credentials/build output/repository metadata and preserves the SQL test-relative path.

## Whole-app endpoint rule check

Rule: the installation’s configured gateway must be used everywhere a socket connects; independent buyers must not silently connect to Yaarzo. Read now: chat hook (room/DM and diagnostics), gateway-session reconnect/send paths, gateway connection helper, Admin endpoint form/setup/probe, public runtime provider/function, approved-host validator, both developer diagnostic routes and their shared page/helper, Node configuration/JWT/protocol/persistence/receipt handlers, installer and Docker configuration. The additional developer diagnostic helper had a fixed Yaarzo endpoint: it now uses the same configured build/runtime endpoint and refuses an empty installation endpoint; its new test passed. Room/DM authorization, durable SQL and background heartbeat do not choose domains and remain unchanged. No scheduled deployment job exists in this setup. These were code checks, not hosted execution; signed-in developer/Admin browser runs remain unverified.
