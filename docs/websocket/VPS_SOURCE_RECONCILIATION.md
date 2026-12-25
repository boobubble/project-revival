# VPS source reconciliation

Date: 2026-12-25 UTC. Synchronized with the current npm package `portable-chat-gateway.zip` (SHA-256 in `VPS_DEPLOYMENT_MANIFEST.md`). No VPS inspection, deployment or LIVE change is implied anywhere in this document.

This document has two parts. **Part 1 is the current source state.** Part 2 is the earlier baseline reconciliation, kept only as historical context; where the two disagree, Part 1 holds.

## Current audit addendum — 2026-12-25

39 gateway tests pass locally. New `retainTargets: true` joins keep independent per-target leases; explicit leave and disconnect release only the proper leases. Existing single-target clients retain their switching behavior. Join request IDs are bounded, and background fanout failures no longer create unhandled rejections. Self-delete is denied rather than routed to moderation. Guest transport is now opt-in, with actor-bound durable nonce/lease/receipt contracts and mixed-identity isolated socket tests. Production activation remains off; guest typing, room read pointers and cross-replica fanout are not supported. No hosted acceptance is claimed.

The live catalogue now contains device receipt/presence/settings tables, with `enabled=false`. This audit did not apply the prepared delivery/presence SQL or activate it. Older absence/unapplied statements below are historical. No VPS, Nginx, port or production activation changed.

## Part 1 — Earlier reconciled source state

### Verdict: SOURCE READY FOR CONTROLLED VPS TESTING

Single instance only, and only after the prepared additive SQL (`docs/websocket/sql/20261221_delivery_presence.sql`) is applied to a separately authorized **isolated** Supabase target and its activation switch is explicitly turned on there (revision 2 of the SQL is hardened and OFF by default; see `DELIVERY_PRESENCE_MIGRATION.md`). It is prepared-only and explicitly **not applied to LIVE Supabase**. This verdict is not production readiness, not hosted acceptance and not permission to deploy, publish or activate.

### Evidence boundary

- **Local tests:** the gateway's `npm test` — 34 scenarios in the current package (29 at the time of this reconciliation, plus 5 database privilege/activation/rollback scenarios added with SQL revision 2), loopback sockets, signed test JWTs, Supabase Auth/authorization/persistence as fixtures. Re-run on 2026-12-21 from a fresh extraction of the package after `npm ci`: 29 passed, 0 failed, 0 skipped (that re-run used Node v24.24.0 / npm 11.21.3; the recorded Node 22.24.0 / npm 10.9.9 clean-install evidence is in `NPM_INSTALLER_TEST_REPORT.md`). Application suite: 86 files, 539 tests passed.
- **Disposable fixtures:** embedded PGlite PostgreSQL executing the exact SQL draft and the delivery adapter; isolated installer upgrade/rollback harness.
- **Hosted acceptance:** none. Actual VPS bytes, processes, ports, Nginx and environment remain uninspected; the VPS facts in Part 2 are user-supplied. No authorized A/B/C sessions were available.

### Current implementation map

| Responsibility | Current source / mechanism |
|---|---|
| Node entrypoint | `server-secure.js`; protocol 3; `/health` liveness, `/ready` dependency check via `chat_gateway_dependencies`, always `acceptanceVerified:false` |
| Configuration | `configuration.js`: environment only — bind host/port, HTTPS Supabase origin, exact allowed origins, `CHAT_PATH`, `CHAT_AUTH_MODE`; fails closed on invalid or missing values; no domain or project ID embedded |
| Account verification | `authentication.js`: `jwks` mode (ES256/RS256 through the project JWKS) or `auth-server` mode (legacy symmetric tokens verified online by Supabase Auth); identity checks and online `auth.getUser` in both |
| Authorization / persistence | `protocol.js`: target parsing, authorization, recipient filtering, persistence before acknowledgment through the existing chat RPCs |
| Delivery receipts | `delivery.js` plus the `device_received` command: durable per-device recipient acknowledgment through authenticated RPCs. The earlier socket-write `dm.message.delivered` frame is no longer emitted |
| Presence | Per-device, expiring room leases across gateway and Supabase-fallback tabs; explicit leave releases the room lease while the identity stays online; missing-pong expiry |
| Admin diagnostic | Read-only protocol-3 probe: authenticates without creating a lease, writing a message or changing configuration |
| Packaging | Node 22+, `package-lock.json`, `npm ci --omit=dev`; Dockerfile/Compose, `community-chat.service`, configure/install/rollback/uninstall scripts and five guides. No `bun.lock` in the package or the source tree |
| Activation controls | Unchanged: Admin refuses `chatEnabled:true`; production chat delivery stays OFF |

### Status of the baseline's findings

| Baseline finding (Part 2) | Current status |
|---|---|
| Delivery receipts partial, not durable | Implemented in source (recipient acknowledgment, durable state, replay, client UI). Depends on the prepared SQL; verified only against local fixtures |
| Edge 1: room leave / cross-room presence | Addressed by per-device leases; local scenarios cover same-room tabs, cross-room identities, explicit leave, room-to-DM switch and mixed fallback leases. Hosted behaviour unverified |
| Edge 2: persistence before fanout failure, lost acknowledgment | Persistence-before-ack and post-persistence fanout failure handling implemented; lost-ack same-ID fallback covered locally. Real RPC idempotency unverified |
| Edge 3: readiness too minimal | `/ready` now checks prepared schema/RPC dependencies. Still not feature acceptance |
| Edge 4: process-local maps, single instance | **Still true.** No multi-replica fanout or shared presence |
| Edge 5: ES256/RS256 only | `auth-server` mode now covers legacy symmetric tokens. The real project's signing algorithm is still unconfirmed |
| Edge 6: guests disabled | **Still true**; guest authentication is hard-disabled in this source |
| Hardcoded configuration on the VPS (supplied) | Source is environment-only. The VPS itself is uninspected |

### Still external

Actual VPS source/config comparison; isolated Supabase with the additive SQL and real PostgREST/JWT behaviour; hosted A/B/C room/DM privacy, receipts, reconnect, restart and load; Docker image/container start; systemd/Nginx/TLS on an authorized disposable host. The existing `/opt/yaarzo-ws` installation, `yaarzo-ws.service`, port 3001 consumers, `/secure-test` and the multiplayer service are untouched and must stay so until a separately authorized cutover.

## Part 2 — Historical baseline (context only)

Everything below describes the earlier source at revision `6d2b1e5095780b06ae4febcd737b092843478b37`. It is retained to show what was found then. It is **not** the current verdict, its capability table is superseded by Part 1, and its test counts are the counts of that time.

### Verdict at that baseline: SOURCE INCOMPLETE (superseded by Part 1)

The repository contains an implemented authenticated room/DM gateway, not the described `NOT_IMPLEMENTED` stub. It is a candidate for an isolated, controlled VPS test deployment of the core protocol, not a complete production-ready implementation of every requested semantic. Durable delivery receipts are absent; presence edge cases and hosted end-to-end behavior require resolution/acceptance. No deployment, application publication, activation, production SQL or LIVE data change was performed in this reconciliation.

External deployment/acceptance is also blocked by uninspected VPS configuration and unavailable authorized account sessions. This does not mean the repository lacks room/DM handlers.

### Evidence boundary (historical)

- The uploaded task reports `/opt/yaarzo-ws/server-secure.js` returns `NOT_IMPLEMENTED — Event handling is not enabled yet`, existing gateway port 3001, secure gateway port 3002, Nginx `/secure-test`, no dedicated secure systemd service, hardcoded configuration and stale source.
- These are **user-supplied VPS findings**, not observations from an SSH session. No VPS file, process, environment or Nginx config was obtained in this task. Consequently, no byte-for-byte VPS diff or deployed hash match is claimed.
- Repository files below were read directly this turn. Local tests were rerun. No LIVE database query or write was needed for this source reconciliation.

### Exact implementation map (historical)

| Responsibility | Current source / mechanism |
|---|---|
| Node entrypoint | `services/chat-gateway/server-secure.js`; exported `createChatGateway`, direct-run `listen`, SIGINT/SIGTERM shutdown |
| Account verification | `authentication.js`: jose remote JWKS, ES256/RS256, issuer/audience/role/sub/expiry checks, non-anonymous identity and online `auth.getUser(token)`; heartbeat revalidation |
| Protocol / persistence adapter | `protocol.js`: target parsing, `authorizeTarget`, `filterAuthorizedRecipients`, `persistChatMessage`, `persistThenNotify`; Supabase JS clients, no separate message database |
| Join / leave | `handleJoin`, `leaveTargetWithPresence`; room/DM authorization through `chat_list_messages`, target subscription and presence heartbeat |
| Send | `handleSend`; joined target required; `chat_send_message` before fanout and committed `message_ack`; same `clientMessageId` retained |
| Fanout privacy | `publishToTarget`: target subscribers, DM participant devices from `chat_conversation_members`, current authorization recheck and bidirectional `chat_user_blocks` filtering |
| Typing | `handleTyping`; authenticated user client `chat_can_send_typing`; active/stop events and five-second expiry |
| Reads | `handleRead`; current authorization, same-target sequence existence via `chat_list_messages`, durable `chat_mark_read`, `read_ack` and scoped hints |
| Edit / delete | `handleMutation`; target-row match then `chat_edit_message` / `chat_delete_message` |
| Presence / cleanup | Identity/device maps, target maps, `chat_heartbeat`, final-identity offline update to `chat_user_presence`, socket cleanup and ping/pong |
| Full client transport | `src/lib/chat/gateway-session.ts`: auth, target join, acknowledgments, heartbeat, fresh-token reconnect and pending-request rejection |
| Application integration | `src/hooks/use-yaarzo-chat.ts`: runtime gate, fresh Supabase sessions, canonical history wakeup, typing/read hints, foreground recovery, same-ID send/read fallback |
| Legacy diagnostic connection | `src/lib/chat/gateway.ts`: authentication only; it is NOT the complete chat transport; default endpoint remains `/secure-test` |
| Activation controls | `src/lib/system/configuration.server.ts` refuses `chatEnabled:true`; `gateway-verification.tsx` labels hosted checks unverified; client checks runtime `enabled && chatEnabled`, otherwise build flag when no runtime config |

### Comparison with supplied VPS description (historical)

| Supplied VPS state | Repository state | Reconciliation action for a future authorized deployment |
|---|---|---|
| Authentication-only event stub | Implemented join/send/typing/read/edit/delete dispatch, no reported NOT_IMPLEMENTED handler | Deploy the complete file set together, never replace only the entrypoint |
| Hardcoded config | Required environment lookup, fail-closed startup for missing credentials/origins | Private environment file; exact original-project binding and approved origins |
| `/opt/yaarzo-ws` | Prepared service uses `/opt/yaarzo-chat` | Separate release directory; do not overwrite port-3001 source |
| Secure process on port 3002 | Defaults loopback 3002 | Inspect occupancy first; select a free loopback port for parallel testing if occupied |
| Existing `/secure-test` | Server accepts `/secure-test` and `/chat`; prepared Nginx snippet adds `/chat` | Preserve existing route/upstream until explicitly authorized cutover; use isolated additive test route |
| No dedicated service | `deploy/yaarzo-chat.service` template exists | Inspect user/path/Node binary and install only under later authorization |

### Capability verification and remaining work (historical)

| Requirement | Source conclusion | Verification limit / missing item |
|---|---|---|
| Authenticated room join/leave | Implemented | Local signed-token socket joins and cleanup exercised; hosted accounts and explicit leave UI unverified |
| Authorized room messages | Implemented | Local authorization/write fixtures pass; real private-room policies and actual JWT algorithm compatibility unverified |
| Private DMs / participant isolation | Implemented, including participant devices on other targets | Local A/B/C isolation and blocking pass; hosted privacy settings, account changes and actual devices unverified |
| Supabase authoritative persistence | Calls existing RPC before acknowledgment | Local persistence fixtures only; actual RPC permissions, idempotency and replay against hosted DB unverified |
| Typing | Implemented start/stop and expiry | Hosted permissions/UI unverified; target leave clears timer without immediate inactive fanout, relying on receiver expiry |
| Read receipts | Durable read-pointer RPC with target/sequence validation | Local fixtures pass; hosted read/unread UI and monotonic DB pointer behavior unverified |
| Delivery receipts | **Partial, not durable** | `dm.message.delivered` means socket write accepted, not browser receipt/read or persisted delivery; client hook does not consume this frame into a delivered UI state; no recipient ack/durable delivery ledger/replay |
| Multi-tab presence/cleanup | Implemented basic session accounting | Local same-target final-tab cleanup passes; room-leave/cross-room edge below is incomplete; mixed Supabase/gateway sessions and graceful service restart unverified |
| Reconnect / Supabase fallback | Implemented fresh credentials, rejoin, history recovery and same-ID fallback | 16 focused client tests pass; they do not prove a running browser chat path or end-to-end fallback idempotency |

#### Source-visible edge cases at that baseline (see Part 1 for current status)

1. `leaveTargetWithPresence` removes a target but `updateRoomPresence(..., "offline")` skips the database offline update whenever ANY identity connection remains, even the leaving connection itself. A room-scoped offline event may therefore differ from the identity-wide database state. The single `lastRoomByIdentity` cannot represent all cross-room device targets. Define expected mixed-tab/mixed-transport semantics and add edge coverage before claiming complete presence.
2. A send can persist before fanout fails. `persistThenNotify` awaits the callback, so some fanout failures can interrupt the positive acknowledgment. Same-ID fallback must be validated against the actual RPC. The in-memory published-ID cache is not a durable recipient delivery ledger.
3. Readiness checks only a minimal `chat_rooms` request; it does not exercise every RPC, authorization policy, Auth JWKS, attachment storage or account-to-account chat. `acceptanceVerified:false` is explicit.
4. All maps, guest replay nonces and message-hint deduplication are process-local. Shared multi-replica pubsub/presence and durable delivery are not implemented. Use only a single test instance unless separately engineered.
5. Server supports ES256/RS256 access tokens only. Confirm the real project's active signing algorithm; HS256-only tokens cannot pass this verifier. No signing algorithm change is authorized by this report.
6. Guest delivery is deliberately disabled by default and absent from the app's new user-only transport path. Do not enable `CHAT_GUESTS_VERIFIED` from local guest-ticket tests.

Friend-wide notifications and cross-tab native notification deduplication are outside this reconciliation's core chat scope and remain unimplemented/unverified; existing notification and multiplayer paths must remain untouched.

### Checks run at that baseline (historical counts)

- Focused application tests (`src/test/gateway-session.test.ts`, `src/test/chat-gateway.test.ts`, `src/test/chat-gateway-ticket.test.ts`, two workers): **3 files, 16 tests passed** at that baseline.
- Gateway test script in `services/chat-gateway`: **13 tests passed** at that baseline. The current package runs the same script with `npm test` and has 29 scenarios (Part 1). Real loopback sockets and cryptographic test JWTs; Supabase Auth/authorization/persistence are fixtures.
- No full application suite, hosted chat browser session, VPS deployment or production acceptance was rerun/claimed here. Prior reports remain historical, not fresh evidence.
- Reported `src/pages/Index.tsx` is absent in this TanStack repository; no stand-in file or second router was created. The attached feature task, not that generated diagnostic, is the reconciliation target.

The hashes for this baseline are no longer listed anywhere; `VPS_DEPLOYMENT_MANIFEST.md` now records only the current package.
