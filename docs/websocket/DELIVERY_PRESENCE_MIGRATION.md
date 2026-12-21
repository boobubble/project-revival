# Delivery/presence migration — hardened revision 2

Date: 2026-12-21 UTC. **Prepared only. Not executed on LIVE Supabase, not activated, nothing deployed.** No VPS, Nginx, service, production flag, existing table, permission or row was changed by this work.

Files:

- `sql/20261221_delivery_presence.sql` — the migration (revision 2).
- `sql/20261221_delivery_presence_rollback.sql` — the dedicated, destructive rollback.

## 1. What the migration creates

| Kind | Objects |
|---|---|
| Tables (3) | `chat_device_settings` (the activation switch, one row), `chat_device_receipts`, `chat_device_presence` |
| Indexes (6) | three primary keys, `chat_device_receipts_user_idx`, `chat_device_presence_room_idx`, `chat_device_presence_expiry_idx` |
| Triggers (3) | `chat_settings_touch`, `chat_receipts_touch`, `chat_presence_touch` |
| Functions (7) | `chat_device_touch`, `chat_device_enabled`, `chat_device_received`, `chat_delivery_state`, `chat_device_lease`, `chat_list_device_presence`, `chat_gateway_dependencies` |

It alters no existing object. It only reads `chat_messages`, `profiles`, `chat_rooms`, `chat_user_blocks`, `chat_read_pointers` and the two `chat_private` authorization helpers, and adds foreign keys from the new tables to `chat_messages`, `profiles` and `chat_rooms` (deleting one of those rows also deletes its receipts or leases).

Changes against revision 1: explicit privilege revocation on tables and functions, the `chat_device_settings` switch with `chat_device_enabled()`, switch checks in the four member-facing functions, and a readiness check that also verifies the privilege boundary and the switch.

## 2. Security privilege matrix

Tables. `REVOKE ALL` is issued for `PUBLIC`, `anon`, `authenticated` and `service_role` before any grant, so nothing a target's default privileges hand out survives (TRUNCATE, REFERENCES, TRIGGER and, on PostgreSQL 17+, MAINTAIN included).

| Table | `anon` | `authenticated` | `service_role` | Row-level security |
|---|---|---|---|---|
| `chat_device_receipts` | none | none | SELECT, INSERT, UPDATE, DELETE | enabled, no policies |
| `chat_device_presence` | none | none | SELECT, INSERT, UPDATE, DELETE | enabled, no policies |
| `chat_device_settings` | none | none | SELECT only | enabled, no policies |

Functions. Every function has `search_path=public, pg_temp`; execute is revoked from `PUBLIC` and all three roles, then granted as listed.

| Function | `anon` | `authenticated` | `service_role` | Runs as |
|---|---|---|---|---|
| `chat_device_received(uuid[],uuid)` | — | execute | — | owner (security definer) |
| `chat_delivery_state(uuid,uuid,uuid[])` | — | execute | — | owner |
| `chat_device_lease(uuid,uuid,text,boolean)` | — | execute | — | owner |
| `chat_list_device_presence(uuid,uuid)` | — | execute | execute | owner |
| `chat_gateway_dependencies()` | — | — | execute | owner |
| `chat_device_enabled()` | — | — | execute | owner |
| `chat_device_touch()` | — | — | — | trigger only |

How a signed-in member is kept inside the boundary:

- No table privilege and no policy: every direct read, write, TRUNCATE, trigger creation or foreign-key reference on the three tables is refused for `anon` and `authenticated`.
- The only path is the four member functions. They take the member from `auth.uid()`, never from an argument, and check room access, conversation membership and blocks through the existing `chat_private` helpers before touching a row. `chat_list_device_presence` accepts a user argument only from the service key or when it equals the caller.
- The functions run as their owner so they can reach `chat_private` and the new tables; this is why the migration must be created by the role that owns `chat_private` (`postgres` on the existing Yaarzo database). RLS is not forced on the owner; with no policies it denies everyone else.
- The service key keeps what the gateway design uses (row maintenance and reading the switch). It cannot TRUNCATE the new tables and **cannot change the switch**.

## 3. Activation behaviour

Applying the migration activates nothing. Two independent switches must both be on before any lease is written or any device-presence list is used.

| Switch | Where | Default | Who can change it |
|---|---|---|---|
| Database switch | `chat_device_settings.enabled` | `false` after the migration | Database owner only, by an explicit statement |
| Application switch | The existing verified gateway chat activation (`chatEnabled` in the saved gateway settings, or the `VITE_CHAT_GATEWAY_CHAT_ENABLED` build flag when no settings are saved) | off | A configuration administrator; the Admin screen refuses it until hosted verification |

No new production flag was added and neither switch is turned on by any script, migration or build step.

Behaviour with the database switch OFF (the state right after the migration):

| Caller | Call | Result |
|---|---|---|
| Current application | lease registration | Not attempted (application switch off) |
| Current application | member list | Original `chat_list_presence` only; the device list is not requested |
| Browser tab still running an earlier build | `chat_device_lease(..., true)` | Succeeds, writes nothing |
| Any caller | `chat_device_lease(..., false)` | Removes that caller's own lease, if any |
| Earlier server build | `chat_list_device_presence` | Error `device_presence_inactive`; it keeps the original member list, exactly as on an unmigrated database |
| Gateway | `chat_device_received`, `chat_delivery_state` | Error `device_delivery_inactive`; nothing written |
| Gateway | `/ready` | 503 (`chat_gateway_dependencies()` is false) |

`chat_list_device_presence` deliberately fails instead of returning an empty list: an empty list would make an earlier server build hide every signed-in member.

Existing chat (send, history, read pointers, original presence, Supabase fallback) uses none of the new objects and is identical with the switch on, off or the migration absent.

To activate later, each step separately authorized, in this order: hosted acceptance on an isolated database; then, as the database owner, `UPDATE public.chat_device_settings SET enabled=true WHERE id;`; then the application's gateway chat activation. To deactivate: turn the application switch off, then `UPDATE public.chat_device_settings SET enabled=false WHERE id;`. Receipts already stored are kept; leases expire within 90 seconds and are no longer read.

## 4. Rollback

`sql/20261221_delivery_presence_rollback.sql` removes exactly the 7 functions and 3 tables listed in section 1 (with their indexes, keys and triggers) and nothing else. **Dropping the tables permanently deletes all stored receipts and leases.** It never touches `chat_messages`, `profiles`, `chat_rooms` or any other existing object or row; tables are dropped without CASCADE.

Procedure:

1. Stop the new gateway; keep the application switch OFF.
2. Database switch OFF: `UPDATE public.chat_device_settings SET enabled=false WHERE id;`
3. Export receipts and compare the count:
   ```sql
   \copy (SELECT message_id,user_id,device_id,received_at,created_at,updated_at FROM public.chat_device_receipts ORDER BY created_at,message_id,user_id,device_id) TO 'chat_device_receipts-export.csv' WITH (FORMAT csv, HEADER true)
   SELECT count(*) FROM public.chat_device_receipts;
   ```
   In a SQL editor, run the same SELECT and download the result as CSV. Keep the file private: it links members to messages. Leases carry no history; exporting them is optional.
4. In the same session, immediately before the script: `SET chat_device.rollback_confirmed = 'receipts-exported';`
5. Run the rollback script.

Safeguards in the script: it refuses to run without the confirmation in step 4, refuses while the database switch is ON, runs as one transaction (any failure leaves everything in place), verifies the three original tables still exist before committing, and clears the confirmation afterwards. It can be run again on an already clean target without effect, and the migration can be applied again after it.

Preferred alternative when no data must be removed: leave the objects in place with both switches OFF. That state behaves like an unmigrated database for every caller.

## 5. Read-only review against the existing Yaarzo database (2026-12-21)

Catalogue inspection only; nothing executed. Reviewed for revision 1 and still applicable to the objects revision 2 shares with it:

- No existing object uses a name from revision 1. **Not re-checked for the names revision 2 adds** (`chat_device_settings`, `chat_settings_touch`, `chat_device_enabled`); repeat the name check before any production run.
- Prerequisites present: primary keys on `chat_messages`, `profiles`, `chat_rooms`; every column read; `chat_private.can_read_room(uuid,uuid)` and `chat_private.is_conversation_member(uuid,uuid)`, owned by `postgres`; `auth.uid()`, `auth.role()`.
- New tables created by `postgres` there would by default give `anon` and `authenticated` TRUNCATE, REFERENCES, TRIGGER and MAINTAIN. Revision 2 revokes them.
- PostgreSQL 17.12; a migration history table exists, so a manual run should be recorded there.

## 6. Test results (disposable databases only)

Gateway package, `npm test`, Node 24.24.0 / npm 11.21.3: **34 passed, 0 failed** (29 earlier scenarios plus 5 new). The recorded Node 22 clean-install run in `NPM_INSTALLER_TEST_REPORT.md` covers the 29 earlier scenarios and was not repeated for revision 2.

New scenarios in `services/chat-gateway/database.test.js`, each on a fresh embedded PostgreSQL 17 whose default privileges hand every new table and function to all API roles (worse than the existing database):

| Scenario | Proves |
|---|---|
| Privilege matrix | Sections 2's tables exactly: 8 table privileges × 3 roles × 3 tables, RLS on with no policies, execute rights and definer/search-path for all 7 functions |
| Privilege boundary | As `anon` and `authenticated`: SELECT, INSERT, UPDATE, DELETE, TRUNCATE, trigger creation and foreign-key reference on the new tables are refused, also with the switch ON; the service key cannot change the switch or TRUNCATE; members cannot act for another member |
| Activation OFF | After the migration: switch false, readiness false, an earlier-build lease call succeeds and writes nothing, device presence and receipts fail without writing, authorization is still checked first; explicit ON then OFF behaves as documented |
| Readiness guard | Readiness turns false if a privilege on the new tables is widened |
| Rollback | Refused without confirmation and while the switch is ON (nothing removed); then removes all 19 created objects, leaves `profiles`, `chat_rooms`, `chat_messages` rows unchanged; migration re-applies and starts OFF; repeated rollback is harmless |

Application suite: see the release reconciliation report for the run recorded with this revision. New file `src/test/device-presence-activation.test.ts` covers the application switch (off by default, on only through the explicit gateway chat activation) and the unchanged member list when device presence is unavailable.

Not tested: a real hosted Supabase project (real tokens, API layer, default privileges), real browsers, the VPS. Those remain hosted-acceptance items.
