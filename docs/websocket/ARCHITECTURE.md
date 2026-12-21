# Yaarzo WebSocket architecture

Status: implementation and local verification complete for the changes described below; hosted activation is blocked. Existing Supabase delivery remains authoritative and enabled.

```text
React chat interface → gateway-session → separate Node WebSocket gateway
                                      → verified Supabase account
                                      → existing authorization/persistence RPCs
                                      → scoped room / participant-device hints
React chat interface → existing Supabase send/history/Realtime fallback
Multiplayer client   → existing separate Socket.IO service (unchanged)
```

## Modules
- `services/chat-gateway/authentication.js`: JWKS signature, issuer, audience, expiration, authenticated/non-anonymous account and online account/session validation.
- `server-secure.js`: independently supervised HTTP/WebSocket service, exact-origin and path checks, serialized commands, connection/identity/target maps, expiry timers, heartbeat, bounded notification deduplication, authorization on fanout and graceful shutdown.
- `protocol.js`: existing target validation, existing secure guest-ticket verifier and existing idempotent persistence RPC adapter. Guest transport is off by default.
- `src/lib/chat/gateway-session.ts`: authenticated transport, acknowledgments, target subscription, retry, heartbeat, immediate credential recovery and cleanup.
- `src/hooks/use-yaarzo-chat.ts`: existing UI/history/Realtime integration, same-ID fallback, token refresh and foreground/network recovery, typing cleanup, receipt/history refresh and DM unread-summary refresh.
- Admin integration settings display transport health separately from unverified authenticated feature acceptance.

## Persistence and authorization
No database migration, table, policy, account or data modification was executed for this task. Existing `chat_messages`, `chat_conversation_members`, `chat_read_pointers`, `chat_user_presence`, `chat_user_blocks` and their existing RPCs are reused. Their relevant columns and RPC definitions were inspected read-only on LIVE. The gateway derives identity from verified credentials; no client user identifier is accepted as the sender. Every recipient is re-authorized; blocking filters apply before sending identifiers. Canonical message history remains fetched through existing authorized application paths, not private message bodies in fanout events.

## Limits and limitations
The gateway is one Node process. Multi-tab/device tracking and five-minute bounded hint deduplication are process-local; durable duplicate-write prevention remains in the existing database RPC. Multiple gateway replicas require shared presence/pubsub infrastructure before deployment. Existing presence storage represents one current room per identity, not a room/session ledger. Friend-wide presence notifications and multi-tab native-notification deduplication were not added or verified. Existing application notification preferences are not bypassed. Delivery means a successful socket write, not proof of device rendering. Supabase database errors fail closed; failure of fanout after a committed write does not change the write acknowledgment into success for uncommitted data. Recovery uses the existing history synchronization.
