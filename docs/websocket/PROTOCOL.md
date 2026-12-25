# Protocol v3 (prepared source)

JSON frames over `/chat`; `/secure-test` retained for compatibility. Origin is required and must match the exact configured allowlist. Authentication comes before all commands.

## Authentication
`{ type: "authenticate", token: "<current Supabase access token>" }` → `authenticated` with server-derived `userId`, or `auth_error` then close 1008. Never treat TCP/WebSocket open as authenticated. Token expiration closes the session; refreshed credentials reconnect. Application ping gets pong; transport ping/pong cleans stale sockets.

## Supported commands
Each mutation/read/join acknowledgment uses the caller's bounded `requestId`. `target` has exactly one UUID: `{ roomId, conversationId: null }` or `{ roomId: null, conversationId }`.

| Commands | Responses / fanout |
|---|---|
| `join`, `room.join`, `dm.join` | `join_ack`, `room.joined` / `dm.joined`, room `presence.snapshot` |
| `leave`, `room.leave`, `dm.leave` | `room.left` / `dm.left`, scoped presence |
| `send_message`, `room.message`, `dm.send` | committed-row `message_ack`, `message` hint and `room.message.created` / `dm.message.created` |
| `room.message.edit` | existing ownership RPC, `room.message.updated`; `room.error` on failure |
| `room.message.delete` | `room.error` with `message_deletion_disabled`; no lookup/write/fanout |
| `typing`, `room.typing.start/stop`, `dm.typing.start/stop` | `typing`, `room.typing` / `dm.typing`, verified user ID and active boolean; five-second expiry |
| `mark_read`, `room.read`, `dm.message.read` | `read_ack`, `read_receipt`, `room.read.updated` / `dm.message.read` |
| `device_received` | Durable `delivery_ack`, sender-only aggregate `delivery_state` |
| `get_delivery_state` | Sender-only durable aggregate counts for requested message IDs |
| `ping` | `pong` |

Message sends require `clientMessageId` UUID, body up to 2000 characters, optional `replyToId` and existing attachment paths (up to four). Persistence occurs before acknowledgment. Sender must have joined the correct target; database RPCs also enforce current authorization/moderation/DM privacy. Read sequences must exist in the same authorized target, preventing future/cross-target pointer advancement. Unsupported events get an error, never privileged execution.

The compatibility `message`/`typing`/`presence`/`read_receipt` hints are consumed by the existing app. Canonical aliases are for protocol consumers; consume one vocabulary, not both, to avoid duplicate UI work. Messages are identifier hints; fetch authorized canonical history. The obsolete socket-write `dm.message.delivered` event is no longer emitted. Only explicit recipient acknowledgment after canonical client-state loading establishes device receipt. Successful `message_ack` carries `persisted: true`, `state: server_accepted` and `fanoutPending`; it does not imply delivery. Presence uses durable per-device leases and room-scoped transitions, separate from identity-wide session state. Guest transport stays off by default; opt-in authenticated guest sockets use the same authorized message protocol, without guest attachment uploads or guest typing. Guest DM read uses the existing guest pointer; guest room read pointers are not supported. See DURABLE_DELIVERY_RECEIPTS.md and PRESENCE_CORRECTNESS.md for replay, privacy and prepared SQL dependencies.

## Multi-room subscriptions

Default joins switch targets for compatibility with existing clients. An explicitly multi-room client sends `retainTargets: true`; up to eight authorized targets retain independent expiring leases. Leaving one target does not release another room, and heartbeat/disconnect refresh or release each lease. Every join requires a nonempty request ID of at most 80 characters.

## Guest admission (opt-in only)

`authenticate_guest` carries a 30-second HMAC ticket signed by the app after validating its HttpOnly guest cookie. Ignore all client actor IDs. Signature/audience/issuer/nonce validation, durable nonce consumption and active guest-session lookup precede authentication. Fresh tickets are required on every reconnect; session expiry and revocation close sockets. `CHAT_GUESTS_ENABLED=true` and a shared secret of at least 32 characters are required; existing database activation must also be on in an authorized isolated target. This work does not activate production.

Per-tab guest leases and durable guest receipts use service-only guest RPCs; member JWT device RPCs remain separate. DM hints reach authorized guest/member devices on other targets. Aggregate receipts combine guest and member identities without counting devices as distinct people. Two guests plus a member, retained stable sender IDs, duplicate sends, unauthorized rooms, actual restart replay denial and revoked sessions are covered by isolated loopback/PostgreSQL tests. Hosted guest acceptance is not claimed.
