# Production acceptance checklist

Date: 2026-12-25 UTC. **NOT EXECUTED on VPS/LIVE.**
Synchronized with package `portable-chat-gateway.zip` (SHA-256 and all file hashes in `VPS_DEPLOYMENT_MANIFEST.md`). Recipient receipt and per-device lease implementations are in the source; external hosted acceptance remains blocked. This is a future checklist, NOT permission to deploy, enable chat, publish, execute production SQL or modify LIVE data now.

## Evidence rules

Every item below starts pending unless explicitly labeled local-only. Record release source hash, server endpoint/port, TLS host, UTC time, tester, authorized A/B/C account identifiers (private evidence only), result and sanitized correlation/message IDs. Keep credentials, JWTs, private message bodies and service keys out of reports. Liveness, fixture results, a 101 upgrade or `authenticated` frame alone are not chat acceptance.

Three evidence classes, never interchangeable:

- **Local tests:** gateway `npm test`, 37 scenarios passed in the current audit (loopback sockets, signed test JWTs, Supabase fixtures); application suite counts are recorded separately in the current platform audit report (simulated socket/unit checks). Details: NPM_INSTALLER_TEST_REPORT.md and PORTABLE_GATEWAY_REPORT.md. Earlier counts (13 and 21 gateway tests) are historical.
- **Disposable fixtures:** embedded PostgreSQL running the prepared SQL; isolated installer upgrade/rollback harness.
- **Hosted acceptance:** every checkbox below. None is passed by the first two classes.

## Source capability boundaries for this package

| Capability | In source | Boundary |
|---|---|---|
| Room/DM join, send, edit, typing, read pointers; self-delete denied | Yes | Hosted accounts and real policies unverified |
| Durable per-device delivery receipts (`device_received`) | Yes | Requires activation on an authorized isolated target; live tables exist but activation is OFF |
| Per-device presence leases, gateway and fallback tabs | Yes | Requires the same SQL; old uninstrumented clients register no lease |
| Token verification | `CHAT_AUTH_MODE=jwks` (ES256/RS256) or `auth-server` (legacy symmetric, online) | Real project's signing algorithm unconfirmed |
| Read-only Admin probe | Yes | Session-only result, not an acceptance record |
| Installation | Node 22+, npm, `npm ci --omit=dev`, committed `package-lock.json` | Installer, systemd, Docker and Nginx not run on any host |
| Guests | Hard-disabled | Unfinished source work; no guest-gateway acceptance |
| Multiple replicas, shared fanout/presence | No | Single instance only |
| Production chat activation | OFF; Admin rejects it | Needs separate approval after hosted acceptance |

## 1. Non-destructive staging gate

- [ ] Obtain actual VPS source/config/process snapshot and compare deployed bytes to the manifest; no secrets in exported evidence.
- [ ] Preserve the existing `/opt/yaarzo-ws` installation and `yaarzo-ws.service` unchanged, the port 3001 gateway, `/secure-test`, Supabase fallback and separate multiplayer service; record their baseline behavior.
- [ ] Inspect 3002 occupancy and choose a separate free loopback test port if necessary. Do not kill/replace existing processes to make space.
- [ ] Confirm the delivery/presence activation switch (`chat_device_settings.enabled`) is OFF on every target until its own authorization, and that the privilege matrix in `DELIVERY_PRESENCE_MIGRATION.md` holds on the real target.
- [ ] Validate exact original Supabase binding, supported JWT signing algorithm and required RPC/table access read-only first; no LIVE schema migrations or policy widening. Prepared additive SQL requires separate isolated-target approval.
- [ ] Verify the package SHA-256, run `sha256sum -c SHA256SUMS`, confirm Node 22+ and npm, and install only with `npm ci --omit=dev` from the unmodified `package-lock.json`.
- [ ] Validate approved browser origins, source/lockfile hashes, runtime versions, user/file permissions, private environment and dedicated systemd configuration.
- [ ] Under separate authorization only, stage service and additive TLS test route; validate Nginx/unit before any reload. Keep application activation OFF.
- [ ] Secure an isolated test client/harness using the existing protocol without bypassing the production app's activation guard. It must expose actual UI/historical messages for end-to-end testing, not just a socket console.
- [ ] Obtain separate explicit permission for account-to-account message writes in designated test rooms/DMs (prefer isolated test environment). This task authorizes no LIVE test writes.

## 2. Authentication and authorization

- [ ] Confirm the project's signing algorithm and set `CHAT_AUTH_MODE` to match (`jwks` or `auth-server`).
- [ ] A/B confirmed, non-anonymous accounts authenticate with actual current Supabase tokens. C supplies privacy isolation checks.
- [ ] Reject missing/tampered/expired/wrong-project/wrong-role tokens; online account/session revocation causes closure with no private events.
- [ ] Reject disallowed/missing Origin and unintended paths, while approved TLS upgrade works.
- [ ] No commands execute before authentication; identity is server-derived and never supplied as trusted sender by client.
- [ ] Recheck authorization after membership/block/privacy changes while connected; removed C receives no subsequent target events.
- [ ] Verify room join, explicit leave, denied private-room join and subsequent sends after leave; no stale target access.

## 3. Authoritative room and DM delivery

- [ ] A sends to authorized room; B sees canonical persisted message; unrelated C sees neither message hint nor presence/read/typing event.
- [ ] Correlate sender acknowledgment with committed `chat_messages` row and sequence; persistence precedes success.
- [ ] Retry identical client ID after dropped acknowledgment: exactly one committed message and one UI message; changed content with reused ID is handled by the actual RPC contract.
- [ ] Room edits obey ownership rules; regular self-delete is denied and only authorized moderation may remove messages and update canonical history; unrelated target/message IDs are rejected.
- [ ] A/B DM delivers only to participants, including B's device viewing another target. C cannot join/read/receive even when it knows conversation ID.
- [ ] Respect bidirectional blocking, DM privacy restrictions, current membership and database failure; no private fanout or false send success.
- [ ] Offline B gets no false delivered claim, then reconnects and retrieves persisted DM/history/unread state.
- [ ] Verify attachment/reply canonical history through existing app access checks; gateway hints are not an alternate private-content store.

## 4. Typing, read and delivery semantics

- [ ] Typing A→B starts, explicitly stops, expires and stays target-scoped; blocked/unrelated C learns nothing. Test leave/disconnect while typing.
- [ ] Read pointer accepts only an existing sequence in the authorized target; forged future/cross-target sequences fail.
- [ ] Actual persisted read pointer remains monotonic; UI read/unread state agrees after tab/device reload and offline recovery.
- [ ] Verify obsolete socket-write `dm.message.delivered` is not emitted; `device_received` requires canonical client rows and durable recipient acknowledgment.
- [ ] Before promising durable delivery: recipient acknowledgment, durable state/idempotency/replay and matching client UI are in the source and pass locally; apply the prepared SQL to an isolated Supabase, then test reconnect/offline/process restart there and hosted.

## 5. Presence, reconnection and failure recovery

- [ ] Same account, two tabs in same room: closing one does not incorrectly make the remaining device offline; final close cleans gateway/device state.
- [ ] Same identity across different rooms, explicit leave while a socket remains authenticated, room→DM switch and mixed gateway/Supabase sessions produce consistent DB/UI presence. Verify the prepared per-device leases across both updated gateway and fallback clients.
- [ ] Abrupt network loss, missing pong and browser foreground suspension recover without stale recipients/typing/presence; token refresh reconnects with fresh identity and rejoins target.
- [ ] Gateway interruption before persistence and after persistence/before acknowledgment triggers the existing same-ID Supabase fallback without duplicate writes/UI.
- [ ] Read acknowledgment failure falls back to the existing pointer RPC; history recovery remains authoritative.
- [ ] Dedicated service restart/SIGTERM clears sockets and recovers history; no durable receipt loss is hidden behind a liveness success.
- [ ] Exercise representative single-instance load/slow clients/provider outage; no multi-replica correctness claim without a separate shared-state design.

## 6. Deployment identity and regression safety

- [ ] Public test health (`/chat-health`) returns `service:chat-gateway` with `protocol:3`, not the older `yaarzo-ws` service, while the existing `/health` still returns `yaarzo-ws`; deployed hashes and upstream PID match the manifest.
- [ ] `/ready` failures return 503, but 200 is still only minimal reachability and explicitly not acceptance.
- [ ] Verify TLS, trusted proxy IP handling, correct route/path, origin checks, loopback firewall and dedicated unprivileged supervisor behavior.
- [ ] Repeat existing port-3001 public flows and `/secure-test` baseline. Verify separate multiplayer actual two-player gameplay/Socket.IO route, not only client unit tests.
- [ ] Confirm no secrets reach browser/public health/audit/report output and no unrelated production rows/schema/settings changed.

## 7. Release decision — separate future authorization required

- [ ] Resolve the remaining external gates (isolated-target SQL prerequisite, actual VPS comparison), record hosted A/B/C acceptance and reviewed evidence, and record any explicitly excluded guest/replica scope.
- [ ] Keep rollback path: existing Supabase chat, unchanged 3001 and multiplayer, removable additive route/service. No destructive SQL cleanup.
- [ ] Obtain explicit release approval before changing endpoint/activation or publishing. Admin currently rejects chat activation; this checklist is not an acceptance token or instruction to bypass it.
- [ ] Reverify after any code/config/hash change. Only then may a separately authorized rollout claim real hosted chat works.

## Current outcome

No hosted boxes checked. Prepared receipt SQL remains unapplied to LIVE. No VPS deployment, activation, web publication, production SQL or LIVE data modification was performed. Repository source comparison, package checksum verification and local tests are complete; actual VPS reconciliation and hosted acceptance remain external. The reported `src/pages/Index.tsx` diagnostic names a file absent from this project and is not used as evidence of a source bug.

## Guest continuation acceptance — still requires hosted testing

- [ ] Provision the matching private ticket secret and opt-in flag ONLY on an authorized isolated host/database. Never enable production from this checklist.
- [ ] Run two real guests and a member across reconnects/tabs, DM and room permissions, stable sender IDs, durable receipts and session revocation; verify old ticket replay after an actual process restart is denied.
- [ ] Verify guest session expiry is independent of the ticket admission deadline, and messages persist with same-ID fallback.
- [ ] Verify guest/member blocking against existing live RPCs, actual UI and historical message privacy.

Guest extension migrations were applied on the existing project with its activation switch left OFF. The older receipt/presence SQL drafts were not applied by this continuation. Local/isolated tests do not check hosted boxes above.
