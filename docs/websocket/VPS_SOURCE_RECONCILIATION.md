# Historical VPS source reconciliation

This is the previous baseline, not the current source verdict. See SOURCE_GAPS_FINAL_REPORT.md for subsequent receipt/presence work and local verification. No VPS inspection is implied.

Date: 2026-12-21 UTC. Inspected source revision: `6d2b1e5095780b06ae4febcd737b092843478b37`.

## Verdict: SOURCE INCOMPLETE

The repository contains an implemented authenticated room/DM gateway, not the described `NOT_IMPLEMENTED` stub. It is a candidate for an isolated, controlled VPS test deployment of the core protocol, not a complete production-ready implementation of every requested semantic. Durable delivery receipts are absent; presence edge cases and hosted end-to-end behavior require resolution/acceptance. No deployment, application publication, activation, production SQL or LIVE data change was performed in this reconciliation.

External deployment/acceptance is also blocked by uninspected VPS configuration and unavailable authorized account sessions. This does not mean the repository lacks room/DM handlers.

## Evidence boundary

- The uploaded task reports `/opt/yaarzo-ws/server-secure.js` returns `NOT_IMPLEMENTED — Event handling is not enabled yet`, existing gateway port 3001, secure gateway port 3002, Nginx `/secure-test`, no dedicated secure systemd service, hardcoded configuration and stale source.
- These are **user-supplied VPS findings**, not observations from an SSH session. No VPS file, process, environment or Nginx config was obtained in this task. Consequently, no byte-for-byte VPS diff or deployed hash match is claimed.
- Repository files below were read directly this turn. Local tests were rerun. No LIVE database query or write was needed for this source reconciliation.

## Exact implementation map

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

## Comparison with supplied VPS description

| Supplied VPS state | Repository state | Reconciliation action for a future authorized deployment |
|---|---|---|
| Authentication-only event stub | Implemented join/send/typing/read/edit/delete dispatch, no reported NOT_IMPLEMENTED handler | Deploy the complete file set together, never replace only the entrypoint |
| Hardcoded config | Required environment lookup, fail-closed startup for missing credentials/origins | Private environment file; exact original-project binding and approved origins |
| `/opt/yaarzo-ws` | Prepared service uses `/opt/yaarzo-chat` | Separate release directory; do not overwrite port-3001 source |
| Secure process on port 3002 | Defaults loopback 3002 | Inspect occupancy first; select a free loopback port for parallel testing if occupied |
| Existing `/secure-test` | Server accepts `/secure-test` and `/chat`; prepared Nginx snippet adds `/chat` | Preserve existing route/upstream until explicitly authorized cutover; use isolated additive test route |
| No dedicated service | `deploy/yaarzo-chat.service` template exists | Inspect user/path/Node binary and install only under later authorization |

## Capability verification and remaining work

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

### Source-visible edge cases, not claimed runtime failures

1. `leaveTargetWithPresence` removes a target but `updateRoomPresence(..., "offline")` skips the database offline update whenever ANY identity connection remains, even the leaving connection itself. A room-scoped offline event may therefore differ from the identity-wide database state. The single `lastRoomByIdentity` cannot represent all cross-room device targets. Define expected mixed-tab/mixed-transport semantics and add edge coverage before claiming complete presence.
2. A send can persist before fanout fails. `persistThenNotify` awaits the callback, so some fanout failures can interrupt the positive acknowledgment. Same-ID fallback must be validated against the actual RPC. The in-memory published-ID cache is not a durable recipient delivery ledger.
3. Readiness checks only a minimal `chat_rooms` request; it does not exercise every RPC, authorization policy, Auth JWKS, attachment storage or account-to-account chat. `acceptanceVerified:false` is explicit.
4. All maps, guest replay nonces and message-hint deduplication are process-local. Shared multi-replica pubsub/presence and durable delivery are not implemented. Use only a single test instance unless separately engineered.
5. Server supports ES256/RS256 access tokens only. Confirm the real project's active signing algorithm; HS256-only tokens cannot pass this verifier. No signing algorithm change is authorized by this report.
6. Guest delivery is deliberately disabled by default and absent from the app's new user-only transport path. Do not enable `CHAT_GUESTS_VERIFIED` from local guest-ticket tests.

Friend-wide notifications and cross-tab native notification deduplication are outside this reconciliation's core chat scope and remain unimplemented/unverified; existing notification and multiplayer paths must remain untouched.

## Fresh checks this task

- `bun run test -- src/test/gateway-session.test.ts src/test/chat-gateway.test.ts src/test/chat-gateway-ticket.test.ts --maxWorkers=2`: **3 files, 16 tests passed**.
- `bun run --cwd services/chat-gateway test`: **13 tests passed**. Real loopback sockets and cryptographic test JWTs; Supabase Auth/authorization/persistence are fixtures.
- No full application suite, hosted chat browser session, VPS deployment or production acceptance was rerun/claimed here. Prior reports remain historical, not fresh evidence.
- Reported `src/pages/Index.tsx` is absent in this TanStack repository; no stand-in file or second router was created. The attached feature task, not that generated diagnostic, is the reconciliation target.

See `VPS_DEPLOYMENT_MANIFEST.md` for exact files/hashes and `PRODUCTION_ACCEPTANCE_CHECKLIST.md` for release gates.
