# Yaarzo database schema inventory

Read-only LIVE pg_catalog inspection on 2026-12-21. No account rows, private messages, secret values or database changes were requested. Full safe inspected metadata is in `live-schema-metadata.json`.

## Verified totals

| Category | Count |
|---|---:|
| Application public tables | 54 |
| Columns | 369 |
| Public enums | 10 |
| Public sequences | 1 |
| Constraints | 239 |
| Indexes (including constraint indexes) | 145 |
| Public functions | 98 |
| Private chat functions | 22 |
| Application triggers including Auth lifecycle | 39 |
| Public policies | 47 |
| Storage policies | 2 |
| Realtime policies | 2 |
| Realtime publication tables | 0 |

## Tables

| Table | Columns | Constraints | Indexes | RLS |
|---|---:|---:|---:|---|
| chat_attachments | 9 | 9 | 5 | Enabled |
| chat_conversation_members | 4 | 3 | 2 | Enabled |
| chat_conversations | 4 | 2 | 2 | Enabled |
| chat_dm_blocks | 6 | 8 | 7 | Enabled |
| chat_guest_claims | 4 | 3 | 2 | Enabled |
| chat_guest_conversation_members | 6 | 3 | 2 | Enabled |
| chat_guest_sessions | 9 | 5 | 4 | Enabled |
| chat_message_reactions | 4 | 4 | 3 | Enabled |
| chat_messages | 16 | 12 | 12 | Enabled |
| chat_messaging_permission_audit | 9 | 1 | 2 | Enabled |
| chat_messaging_permissions | 9 | 2 | 1 | Enabled |
| chat_moderation_actions | 10 | 7 | 6 | Enabled |
| chat_rate_buckets | 3 | 2 | 1 | Enabled |
| chat_rate_limit_settings | 5 | 5 | 2 | Enabled |
| chat_read_pointers | 6 | 5 | 5 | Enabled |
| chat_reports | 10 | 7 | 7 | Enabled |
| chat_restrictions | 10 | 7 | 5 | Enabled |
| chat_room_members | 4 | 3 | 2 | Enabled |
| chat_room_secrets | 2 | 2 | 1 | Enabled |
| chat_rooms | 13 | 8 | 4 | Enabled |
| chat_settings | 13 | 6 | 2 | Enabled |
| chat_settings_audit | 6 | 2 | 3 | Enabled |
| chat_user_blocks | 3 | 4 | 2 | Enabled |
| chat_user_presence | 9 | 7 | 4 | Enabled |
| chat_user_settings | 3 | 2 | 1 | Enabled |
| dashboard_visibility | 10 | 4 | 3 | Enabled |
| profiles | 8 | 8 | 3 | Enabled |
| social_audit | 6 | 2 | 1 | Enabled |
| social_community_roles | 5 | 4 | 1 | Enabled |
| social_competition_maintenance | 4 | 3 | 1 | Enabled |
| social_competition_results | 8 | 10 | 4 | Enabled |
| social_competition_settings | 14 | 14 | 1 | Enabled |
| social_configuration | 4 | 2 | 1 | Enabled |
| social_entries | 19 | 6 | 4 | Enabled |
| social_entry_owners | 2 | 3 | 1 | Enabled |
| social_friendships | 6 | 5 | 2 | Enabled |
| social_interactions | 9 | 7 | 4 | Enabled |
| social_ledger | 9 | 6 | 4 | Enabled |
| social_notifications | 7 | 2 | 2 | Enabled |
| social_preferences | 3 | 2 | 1 | Enabled |
| social_rate_windows | 3 | 2 | 1 | Enabled |
| social_requests | 5 | 2 | 1 | Enabled |
| social_user_badges | 3 | 3 | 1 | Enabled |
| system_config_admins | 2 | 2 | 1 | Enabled |
| system_configuration_audit | 7 | 2 | 3 | Enabled |
| system_integrations | 10 | 4 | 1 | Enabled |
| system_runtime_settings | 5 | 3 | 1 | Enabled |
| system_secret_store | 7 | 3 | 2 | Enabled |
| user_roles | 4 | 3 | 2 | Enabled |
| yaarzo_game_commands | 6 | 3 | 2 | Enabled |
| yaarzo_game_results | 10 | 6 | 4 | Enabled |
| yaarzo_game_rooms | 5 | 2 | 2 | Enabled |
| yaarzo_game_transports | 4 | 2 | 1 | Enabled |
| yaarzo_room_audit | 7 | 5 | 3 | Enabled |

## Platform and dependency coverage

- Private `chat-attachments` bucket: 50 MiB file limit; PNG/JPEG/WebP/GIF. Objects themselves were not read.
- Installed extensions: plpgsql, pg_stat_statements, uuid-ossp, pgcrypto, supabase_vault. Managed schemas/extensions must be supplied by the customer Supabase host; no managed tables are reconstructed.
- Only profiles/user_roles reference auth.users. The verified on_auth_user_created trigger invokes public.handle_new_user and creates a profile, not administrator privileges.
- Source uses realtime private broadcast topics and realtime.send; an empty postgres_changes publication does not mean broadcast has been verified.
- pg_depend returned no explicit function-to-function edges. PL/pgSQL body references still require private chat helper definitions, source reconciliation and runtime tests; absence of catalog edges is not proof of independence.
- Metadata includes column types/defaults/nullability, PK/FK/unique/check definitions, indexes, function definitions/grants, triggers, policies, schema/sequence/default privileges and platform configuration.
- Two function bodies (social_flag/social_execute) were redacted in the available tool export. They are excluded rather than guessed. The redacted system_commit_configuration comparison was reconciled against the previously executed exact source migration.

## Source reconciliation

- The three existing source migrations only cover configuration tables/functions. They are not a complete baseline.
- Static source RPCs yaarzo_admin_catalog, yaarzo_save_admin_catalog and yaarzo_set_global_role are absent from LIVE; their behavior is not invented.
- Installation package includes 54 structural tables and 118 available functions. There are 755 catalog object entries across included categories, excluding 369 columns; indexes supporting constraints remain separately counted catalog objects.
- Complete fresh installation remains blocked by unresolved definitions, source RPC dependencies, platform verification and isolated Supabase execution.

## Security review

- All 54 public tables have RLS enabled. Nine intentionally/server-only tables have no user policies; that is not permission to expose them.
- LIVE linter reports 37 existing findings: 9 no-policy informational findings, 27 signed-in SECURITY DEFINER warnings, and one disabled leaked-password-protection warning. No LIVE changes were made to resolve them.
- Reconstructed grants/policies preserve verified definitions, including inherited storage policies that still need customer security testing. Do not label the package security-certified.

- Performance advisor separately reports 13 unindexed foreign keys, 9 Auth RLS initialization-plan findings and 1 duplicate index. These are existing LIVE findings and were not modified.
