# Live Latency Check

## Scope and access
Admin → System Monitoring → Live Latency Check (`/admin/live-latency`) uses the existing `system_is_config_admin` permission check, Supabase Auth middleware and private no-store server responses. Both history and execution verify the signed-in caller before privileged reads, network requests or report writes. Anonymous/non-admin access is denied; a hidden button is not the authorization boundary.

## Files
- `src/lib/system/latency.ts`: command/threshold schemas, status rules and statistics.
- `src/lib/system/latency-probes.server.ts`: timed HTTP and read-only authenticated socket probes.
- `src/lib/system/latency.server.ts`, `latency.functions.ts`: trusted saved configuration, caller authorization and durable history.
- `src/components/admin/live-latency.tsx`, `src/routes/admin/live-latency.tsx`, `src/components/admin/admin-shell.tsx`: controls, results, trend/history and JSON download.
- `src/routes/api/public/health.ts`: public application liveness only, no private data or writes.
- `services/chat-gateway/server-secure.js`: opt-in diagnosticPing protocol, no leases/joins/messages; retains older read-only diagnostic behavior.
- Focused tests: `src/test/system-latency*.test.ts`, existing websocket setup tests and gateway tests.
- Tool-managed migration: private `system_latency_checks` report history; authenticated configuration-admin reads only, service-role insert/read, no browser writes.

## Trusted checks
- Website: saved application domain homepage, or existing Lovable published origin in production mode.
- API: same trusted origin `/api/public/health` (new endpoint becomes public only after separate publication).
- Critical runtime: existing same-origin `/api/public/runtime`.
- Supabase: active project `/rest/v1/chat_rooms?select=id&limit=0`, no row data retained.
- Authentication: active project `/auth/v1/health`, no account data read.
- WebSocket: saved approved WSS integration, with the trusted application Origin. The server forwards the signed-in administrator token only after configuration-admin authorization and host validation. No arbitrary input URL or shell command is supported.

HTTP timings use a monotonic clock until headers arrive, cancel the body, and do not follow redirects. Socket handshake and nonce-correlated server pong have separate measurements. The local Node preview may not support the Worker outbound-upgrade API; that returns Unavailable rather than attempting a leased chat session. Gateway deployment is separate and was not performed; an older installed gateway closes after authentication and cannot provide a diagnostic round trip.

Commands: `yaarzo health`, `yaarzo latency`, `yaarzo websocket`, `yaarzo database`, `yaarzo api`, `yaarzo full-check`. Health, latency and full-check run all seven measurements; database/API/socket commands select their independent subsets.

Default thresholds: slow ≥500 ms, critical ≥2000 ms, timeout 8000 ms; enforce slow < critical < timeout, with timeout 1000–15000 ms. HTTP failures retain elapsed attempt time separately, never as successful latency. Summaries exclude missing/failed latency values; any unavailable selected check makes overall connectivity Unavailable. These are request failures, not ICMP packet-loss measurements. Timestamps and initiating administrator are stored with each report; history reads latest 50 records.

Auto-refresh is user-selected, runs only while this page is visible, has a minimum 30-second interval, skips overlapping runs and cleans up on unmount. It is not a scheduled server job. The owner selected client safeguards only; no custom server-side throttling will be added. Client safeguards are not a shared server abuse limit. No standard backend limiter was invented.

## Verification
- Focused app authorization/probe/setup tests pass; regression cases cover command/threshold rejection, SSRF allowlist rejection, elapsed timings, HTTP failure/timeout handling, summaries, concurrent requests and nonce-correlated socket timings.
- 42 gateway tests passed, including real local diagnostic authentication/ping/pong with zero device leases and message writes.
- Browser: actual signed-out access blocked; local `/api/public/health` returned 200; isolated response fixtures checked Run Live Check, Run Command, unsupported command rejection, refresh controls, result/history rendering and an actual JSON download. Desktop 1280×1800, tablet/current preview 770×585 and phone 390×844 have no horizontal overflow. Fixture results are not operational administrator acceptance.
- Real standalone probes from the sandbox returned: website HTTP 200 at 3156.70 ms (Critical under defaults), local API HTTP 200 at 3.23 ms, Supabase HTTP 200 at 354.23 ms, Auth HTTP 200 at 292.18 ms. These are one-time samples from this environment, not promises or hardcoded dashboard values.

## Remaining boundaries
The user-managed Supabase project does not provide a minted administrator test session here. Genuine signed-in execution and durable report save/reload remain unverified; tests verify denial and isolated UI behavior. Production API endpoint availability and gateway nonce ping/pong need separately authorized publishing/deployment and hosted acceptance. No deployment, VPS/firewall/port changes, gateway activation, secrets or unrelated feature changes occurred.

The database migration reported 78 pre-existing security/linter notices and no new findings; they remain outside this task.