# Yaarzo WebSocket source-gap final report

Date: 2026-12-21 UTC.

> Packaging update: this earlier source-gap report retains its original Bun-based commands as historical evidence. Current portable releases use Node 22+, `package-lock.json`, `npm ci --omit=dev` and `npm test`; Bun is no longer a prerequisite. See `NPM_INSTALLER_TEST_REPORT.md` for the later clean Node 22 verification.

## Verdict

**SOURCE READY FOR CONTROLLED VPS TESTING** — single-instance prepared source, with an explicit prerequisite: apply the reviewed additive SQL to a separately authorized isolated Supabase target first. This verdict is NOT production-ready, NOT hosted acceptance, NOT permission to connect/deploy/publish and NOT a claim that the unapplied receipt schema exists on LIVE.

The decision is based on implemented recipient acknowledgments, authenticated durable SQL contracts, canonical client-state receipts/UI, room/device lease tracking, same-ID failure reconciliation and dependency readiness; not merely on test counts.

## 1. Files changed

- `AGENTS.md`
- `docs/websocket/DURABLE_DELIVERY_RECEIPTS.md`
- `docs/websocket/FAILURE_RECOVERY.md`
- `docs/websocket/PRESENCE_CORRECTNESS.md`
- `docs/websocket/PRODUCTION_ACCEPTANCE_CHECKLIST.md`
- `docs/websocket/PROTOCOL.md`
- `docs/websocket/SOURCE_GAPS_FINAL_REPORT.md`
- `docs/websocket/VPS_DEPLOYMENT_MANIFEST.md`
- `docs/websocket/VPS_SOURCE_RECONCILIATION.md`
- `docs/websocket/sql/20261221_delivery_presence.sql`
- `roadmap.md`
- `services/chat-gateway/README.md`
- `services/chat-gateway/bun.lock` (historical: since removed; the package and source tree now carry `package-lock.json` only)
- `services/chat-gateway/database.test.js`
- `services/chat-gateway/delivery.js`
- `services/chat-gateway/package.json`
- `services/chat-gateway/protocol.js`
- `services/chat-gateway/protocol.test.js`
- `services/chat-gateway/server-secure.js`
- `services/chat-gateway/server.test.js`
- `src/components/admin/gateway-verification.tsx`
- `src/components/chat/chat-parts.tsx`
- `src/hooks/use-yaarzo-chat.ts`
- `src/lib/chat/chat.functions.ts`
- `src/lib/chat/delivery-state.ts`
- `src/lib/chat/gateway-session.ts`
- `src/test/delivery-state.test.ts`
- `src/test/gateway-session.test.ts`

The imported TanStack app, original Supabase binding, existing chat history/attachments/notifications and separate multiplayer service remain in place. The previous reconciliation document is retained as historical evidence and explicitly links to this update. The manifest now records updated gateway/web byte fingerprints.

## 2. Database changes prepared, NOT executed

`docs/websocket/sql/20261221_delivery_presence.sql` (revision 2 adds the `chat_device_settings` activation switch, explicit privilege revocation and a dedicated rollback script; see `DELIVERY_PRESENCE_MIGRATION.md`) creates:

- `chat_device_receipts`: message, recipient user, connection/device-session ID and original received timestamp; unique per message/user/device.
- `chat_device_presence`: user/device, transport, nullable room and expiring lease.
- Supporting indexes, timestamp triggers, authenticated received/state/lease/scoped-presence functions and a service-only dependency check.
- Explicit service grants and RLS; no direct browser receipt/presence table grants. Functions validate current authenticated identities, access and blocks.

Original message history, attachments, pointers, policies and RPCs are not replaced. No backfill, fabricated delivery, production migration or LIVE data write occurred. LIVE metadata/RPC definitions were inspected read-only. SQL was executed only inside disposable local PGlite fixtures. Rollback/recovery procedure is documented in FAILURE_RECOVERY.md; no destructive rollback script was generated.

## 3. Tests and exact results

| Check | Exact result | Boundary |
|---|---|---|
| Gateway `bun run test` | 21 passed, 0 failed, 0 skipped | Real loopback sockets with signed test JWTs and fixture Supabase; two real embedded PostgreSQL adapter/SQL tests |
| Focused application tests | 4 files, 20 passed | Gateway session/connection/ticket and delivery-state rules |
| Full application suite | 84 files, 529 passed; exit 0, no unhandled errors | Existing regression suite, maxWorkers=2 |
| TypeScript | Latest platform build entry: build OK | Current app source typecheck |
| Changed-code ESLint | Exit 0, no diagnostics | Changed app, tests and gateway JS |
| Production `bun run build` | Exit 0, client/server output generated | Built, not published |
| Running app browser | Passed | Guest admin gate, account navigation, homepage, public runtime chatEnabled OFF, no page errors |

Gateway/socket checks include recipient ack, own/unrelated rejection, duplicate and multi-device receipts, genuinely offline recipient replay, gateway restart with retained receipt storage, cross-room identities, same-room tabs, explicit leave, room-to-DM switching, mixed fallback leases, missing transport pong/final cleanup, pre-persistence failure, fanout failure after persistence, lost socket acknowledgment with same-ID fallback and readiness dependency outage.

Embedded PostgreSQL tests execute the exact draft and actual delivery adapter: durable idempotency and snapshot recovery, read pointer count, bidirectional blocks, unauthorized access, mixed transport leases, expiry/final removal, RLS and denied direct browser grants. They do not substitute for real Supabase PostgREST/JWT behavior or hosted concurrent accounts.

The first full run exposed synchronous optional-lease adapter errors in existing mocks; error handling was corrected, and the full suite rerun passed. The generated `src/pages/NotFound.tsx` diagnostic refers to a path absent from this project; no alternate pages/theme implementation was invented.

## 4. Remaining source gaps and boundaries

No unresolved blocker was observed for the implemented single-instance, updated-client receipt/lease protocol in these local checks. Remaining release verification is external: actual isolated Supabase grants/PostgREST/auth, hosted sockets, independent A/B/C browsers, privacy changes during live sessions, real browser suspension/reconnect and actual VPS restart/load.

Known scope boundaries: process-local fanout does not support multiple replicas; device IDs identify connection sessions, not durable physical hardware; replay is target-history based; old uninstrumented client versions do not register leases and require coordinated staged client/gateway compatibility testing. Legacy single-row presence is retained for compatibility but is not treated as a multi-room identity model. No new friend-wide notifications or cross-tab native-notification deduplication was added; existing notifications remain unchanged. Guest gateway access remains hard-disabled. Unrelated independent-installation blockers remain unchanged.

## 5. VPS deployment readiness

Runtime source/dependency manifest, protocol and recovery guidance are prepared. Actual VPS bytes, runtime/configuration, Nginx, process ownership, port occupancy and A/B/C acceptance remain uninspected. No VPS connection, systemd installation/start, Nginx change, port change or deployment took place. The previously prepared service/proxy templates were not changed or installed. Controlled staging still needs a separately authorized isolated database and authorized accounts; LIVE migration is not part of this task.

## 6. Production activation status

**OFF.** Public runtime inspection confirmed chat delivery is not enabled. No production feature flag was changed. No publication occurred. `/health` is liveness only; `/ready` checks dependencies and always reports `acceptanceVerified: false`. Admin UI states that durable SQL is prepared but unapplied to LIVE and hosted messaging/receipts remain unverified.
