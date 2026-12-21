# Presence correctness

## Two different scopes

Identity-wide online means at least one unexpired authenticated device lease. Room online means at least one unexpired lease for that identity in that room. Room departure is not an identity-offline event. Gateway events explicitly use `scope: room`; no friend-wide identity offline notification is emitted.

`chat_device_presence` records `(user_id,device_id)`, transport, nullable room and a 90-second expiry. Every gateway connection gets its own server-issued UUID. Every fallback chat tab registers its own authenticated Supabase lease while gateway chat is activated; with it off, tabs register nothing. Active leases refresh every 25–30 seconds; explicit cleanup removes only that device's lease. A room-to-DM switch retains an identity lease with a null room.

There is no single last-room identity map. Two tabs can occupy different rooms; leaving one room does not change the other tab. Multiple tabs in the same room remain online until the final room lease departs, even while another identity connection views a DM. Explicit leave clears typing and subscriptions before checking the durable room lease set. A remaining fallback tab prevents a false room-offline event.

## Database/UI reconciliation

The original single-row `chat_user_presence`/heartbeat remains intact for backward compatibility and guests. It cannot model multiple rooms. On a migrated target **with both activation switches on** (database `chat_device_settings.enabled` and the application's verified gateway chat activation), registered-user room lists use `chat_list_device_presence`; with either switch off the original list is used unchanged and no lease is written (`DELIVERY_PRESENCE_MIGRATION.md`). When active, legacy guest rows remain available through the original access-controlled contract. Gateway does not overwrite the entire identity's legacy row with offline when one room device leaves. Existing notifications and multiplayer are untouched.

Room queries preserve `can_read_room` and bidirectional block checks. New functions deny unauthenticated or other-user caller identities. When a dependency fails, no offline event is guessed. Leases expire and room UI's existing polling repairs stale state. Final device removal updates the new table; identity presence derives from active leases rather than destructively rewriting a single legacy row.

## Suspension, abrupt failure and restart

Transport ping/pong terminates dead sockets after a missed heartbeat cycle. Client foreground/network recovery reconnects using current credentials. Heartbeat refreshes serialize with command processing, and cleanup waits behind in-flight commands before removing the lease. Explicit typing stops/timeout and disconnect clear stale typing. Expired leases are ignored immediately by reads; old expired rows are pruned opportunistically, with no cron job.

A process crash cannot instantly notify every browser: its last leases expire within 90 seconds; room polling repairs UI without pretending instantaneous identity-offline proof. Multiple gateway replicas are not supported by the process-local fanout layer, even though leases are durable. Anonymous/guest gateway authentication stays disabled.

## Verification boundary

Real local socket tests cover cross-room identities, multiple tabs, explicit leave, room-to-DM switches, abrupt termination and mixed fallback leases. Real embedded PostgreSQL tests cover expiry, scoped reads and final-device removal. Actual suspended browsers with separate authenticated Supabase sessions, live network outages and hosted restart acceptance still require the controlled test environment.
