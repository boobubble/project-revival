# Failure recovery and unapplied SQL

## Message ordering

`persistThenNotify` returns a successful persisted result even if subsequent fanout throws, setting `fanoutPending`. The sender acknowledgment explicitly proves persistence/server acceptance, not delivery. Fanout dedup entries are removed on dependency exceptions so a retry can notify again. Message IDs are only hints: canonical reads and the existing merge logic suppress duplicate messages.

Before-persistence RPC rejection produces a failed send and no fanout. A transport exception or lost acknowledgment is uncertain, not proof that the message failed. The existing client retries through Supabase with the SAME client message ID; `chat_send_message` remains the canonical idempotency contract. After persistence/before acknowledgment, fallback reconciles the already committed row. Neither gateway nor fallback creates a replacement client ID.

Fanout failure does not undo committed history. Offline/reconnecting clients repair through canonical reads. `delivery_ack` succeeds only after durable receipt insertion; its loss is safe to retry. Notification fanout after receipt persistence is best effort and periodic sender snapshots repair missed hints. Existing read acknowledgments and Supabase fallback are preserved.

## Migration/recovery procedure — NOT executed on LIVE

Prepared additive SQL (revision 2, hardened): `sql/20261221_delivery_presence.sql`. Besides the objects below it creates the `chat_device_settings` activation switch, OFF by default; see `DELIVERY_PRESENCE_MIGRATION.md` for the privilege matrix and activation behaviour. It creates two new public tables, indexes, timestamp triggers and bounded authenticated receipt/lease/snapshot functions plus a service-only dependency check. No original tables, policies or functions are replaced. No message history or receipt backfill is performed. Explicit service-role grants and RLS are present; direct authenticated table writes are not granted.

1. On a separately authorized disposable Supabase target, verify original profiles, rooms, messages, read pointers and `chat_private` authorization functions. Compare original RPC signatures to the deployment manifest.
2. Review and checksum the exact draft; apply its entire BEGIN/COMMIT transaction once. On any error, roll back; do not partially resume or suppress CREATE conflicts.
3. Verify new grants/RLS/function privileges, authenticated receipt authorization and `/ready` on that target. Test the actual PostgREST/JWT behavior, not only embedded PostgreSQL.
4. Keep production activation OFF; stage an isolated controlled gateway/client without changing LIVE or ports 3001/3002.
5. Preserve database backup and canonical Supabase fallback as the recovery path.

Rollback before commit is transactional. After commit, prefer turning both activation switches OFF and retaining the additive tables/receipts: that state behaves like an unmigrated database. A dedicated destructive rollback, `sql/20261221_delivery_presence_rollback.sql`, removes only the new functions, triggers and tables; it permanently deletes stored receipts and leases, refuses to run without an explicit export confirmation or while the database switch is ON, and is transactional. Export procedure and safeguards: `DELIVERY_PRESENCE_MIGRATION.md`. It never drops `chat_messages`, read pointers, attachment objects or original chat policies.

## Readiness and logs

`/health` is process liveness only. `/ready` checks the service-only database dependency function, required RPC signatures, new authenticated execute privileges, service grants and RLS. A missing draft migration yields 503. `acceptanceVerified` is always false. Responses contain no credentials, JWTs or private message content. Local readiness and fixture test success are not hosted acceptance.

## Remaining verification

No VPS connection, systemd/Nginx change, deployment, publication, LIVE SQL, feature-flag change or hosted A/B/C test was performed. Existing installation-engine blockers are unrelated and unchanged. Multiple replicas, friend-wide new notification semantics and durable hardware identity are outside this single-instance device-session protocol.
