# AI-room database contract inventory

Review only. No hosted installation has been performed. The connected live catalog read on 2027-01-02 returned none of the eight public ai_room functions. The prepared baseline is an add-on to the real Yaarzo schema, not a replacement database installer. In-memory tests use explicit fixtures and are not hosted acceptance.

## New private tables

All six tables are postgres-owned with RLS enabled, no policies, no schema usage or direct table/sequence access for PUBLIC, anon, authenticated or service_role. Worker access is only via explicitly granted postgres-owned SECURITY DEFINER public functions with an empty search_path.

| Table    | Purpose / dependencies                                                                                                            |
| -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| settings | Master switch, version, model attestation, budget/request/room limits; off by default                                             |
| profiles | 50 definitions; member_id unique FK to public.profiles, room_id FK to chat_rooms; online/offline leases; pool ID primary key      |
| rooms    | Explicit disclosed public allowlist; FK to chat_rooms; cooldown/human participation boundaries                                    |
| events   | Unique human-event key and queue; FK to chat_rooms and optional chat_messages source; pending lookup indexes                      |
| runs     | PK/FK to events; FKs to profiles, rooms, canonical messages; reservations, actual usage, status, lease and separate timing fields |
| audit    | Immutable administration actions; row and truncate rejection triggers; no browser/service write grant                             |

Every referencing FK has a leading index (primary/unique or explicit). Existing canonical tables remain unchanged except two named enqueue triggers. No auth/storage/realtime managed schema changes are included. Canonical AI messages and presence use normal tables/functions.

## Every added function

| Function signature | Allowed caller / purpose |
| `ai_room_private.immutable_audit()` | No browser/service EXECUTE; owner-only internal helper |
| `ai_room_private.assert_admin()` | No browser/service EXECUTE; owner-only internal helper |
| `ai_room_private.validate_settings(p jsonb)` | No browser/service EXECUTE; owner-only internal helper |
| `public.ai_room_snapshot()` | authenticated EXECUTE; verified configuration administrator only |
| `public.ai_room_command(_payload jsonb)` | authenticated EXECUTE; verified configuration administrator only |
| `public.ai_room_bind(_id uuid,_member uuid)` | service_role EXECUTE only; private trusted worker/provisioner |
| `ai_room_private.enqueue()` | No browser/service EXECUTE; owner-only internal helper |
| `ai_room_private.welcome()` | No browser/service EXECUTE; owner-only internal helper |
| `public.ai_room_maintain()` | service_role EXECUTE only; private trusted worker/provisioner |
| `public.ai_room_claim()` | service_role EXECUTE only; private trusted worker/provisioner |
| `public.ai_room_finish(_id uuid,_output jsonb,_error text,_ambiguous boolean)` | service_role EXECUTE only; private trusted worker/provisioner |
| `public.ai_room_verify_model(_provider text,_model text)` | service_role EXECUTE only; private trusted worker/provisioner |
| `public.ai_room_provisioning()` | service_role EXECUTE only; private trusted worker/provisioner |

## Every added trigger

- `ai_room_audit_rows`: BEFORE UPDATE OR DELETE ON ai_room_private.audit FOR EACH ROW; `ai_room_private.immutable_audit()`.
- `ai_room_audit_truncate`: BEFORE TRUNCATE ON ai_room_private.audit FOR EACH STATEMENT; `ai_room_private.immutable_audit()`.
- `ai_room_enqueue`: AFTER INSERT ON public.chat_messages FOR EACH ROW; `ai_room_private.enqueue()`.
- `ai_room_welcome`: AFTER INSERT OR UPDATE ON public.chat_user_presence FOR EACH ROW; `ai_room_private.welcome()`.

## Required existing functions and types

- auth.uid() -> uuid; existing Supabase authentication and roles anon/authenticated/service_role/postgres.
- public.system_is_config_admin() -> boolean; ordinary invoker semantics must remain; never stub it to true.
- public.chat_join_room(uuid,uuid,text): canonical membership, permissions and password handling.
- public.chat_heartbeat(uuid,uuid,uuid,text): canonical leased presence.
- public.chat_send_message(uuid,uuid,uuid,uuid,uuid,text,uuid,jsonb) -> public.chat_messages: canonical writes, moderation/rate-limit triggers and room broadcast.
- public.chat_assert_messaging_permission(text,uuid,boolean): canonical restrictions.
- chat_private.can_read_room(uuid,uuid) -> boolean.
- chat_private.is_restricted(public.chat_restriction,uuid,uuid,uuid) -> boolean.
- realtime.send(jsonb,text,text,boolean): existing private broadcasts; worker topic ai-room-worker/event wake. An isolated host must prove private service subscription and reject human/anonymous subscription. No new realtime RLS widening is supplied.
- public.chat_restriction enum; public.chat_messages composite; room visibility/status-compatible existing columns.
- PostgreSQL built-ins gen_random_uuid, advisory locks, JSONB, clock_timestamp and PL/pgSQL.

The live read confirmed these direct functions exist; canonical helpers are postgres-owned with fixed public,pg_temp paths. auth.uid and realtime.send retain managed ownership. This is not proof that the isolated target contains them.

## Required canonical columns

- public.profiles: id, display_name (provisioner also uses gender, bio, avatar_url).
- public.user_roles: user_id, role.
- public.chat_rooms: id, name, visibility, archived_at, sort_order.
- public.chat_room_members: room_id, user_id.
- public.chat_messages: id, room_id, conversation_id, sender_user_id, sender_guest_id, body, kind, deleted_at, created_at, seq, client_message_id; canonical function returns the full existing composite.
- public.chat_user_presence: presence_key, user_id, room_id, status, last_seen_at.
- auth.users: id, raw_app_meta_data, banned_until (read only; provisioning uses Auth Admin API, never SQL writes to auth.users).
- Existing system_config_admins, system_secret_store, system_integrations and authentication contracts are needed by the app, not newly created by this add-on.

Retain the entire existing Yaarzo canonical dependency graph: chat_* helper functions, enum types, grants/RLS, moderation/rate-limit tables, auth lifecycle triggers and scoped realtime policies. The add-on does not recreate them. Do not transplant test fixtures into a hosted database. Run PREFLIGHT.sql and compare real canonical function definitions with the source baseline before approval; an unresolved/transitively missing dependency blocks installation.

## RLS and rollback acceptance

VERIFY.sql reports ownership/RLS/policies, grants, function search paths, triggers, pool counts and disabled defaults. anon must execute no ai_room RPC. Non-admin authenticated users must fail snapshot/command; authenticated must not execute maintain/claim/finish/bind/provisioning/verify_model. service_role must not access private tables/helpers directly. Admin checks use the real signed-in caller, not an injected browser ID.

Rollback is disable-and-preserve, not uninstall: stop the isolated worker, drain/expire in-flight leases, set ai_room.rollback_confirmed in the same owner session, run AI_ROOM_ROLLBACK.sql. It removes AI enqueue triggers and worker grants and removes AI presence, but preserves all canonical messages, member accounts, pool definitions, runs, audit and schema. Never DROP CASCADE or delete account history. Baseline is one-shot; do not rerun after rollback. Restore a fresh isolated schema from the reviewed base if clean reinstallation is required. A failed baseline transaction rolls back atomically; check no schema/triggers were left before retrying the same reviewed bytes.
