-- Verified schema reconstruction; NOT executed on LIVE.

-- Clean customer databases only. Unresolved function definitions block execution.

SET LOCAL search_path = public, extensions, pg_temp;

SET LOCAL check_function_bodies = false;

CREATE SCHEMA IF NOT EXISTS chat_private;

REVOKE ALL ON SCHEMA chat_private FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA chat_private TO service_role;

CREATE TYPE "public"."app_role" AS ENUM ('admin', 'moderator', 'user');

CREATE TYPE "public"."chat_room_visibility" AS ENUM ('public', 'private');

CREATE TYPE "public"."chat_room_role" AS ENUM ('owner', 'moderator', 'member');

CREATE TYPE "public"."chat_restriction" AS ENUM ('mute', 'ban');

CREATE TYPE "public"."chat_mod_action" AS ENUM ('mute', 'unmute', 'kick', 'ban', 'unban', 'delete_message', 'warn');

CREATE TYPE "public"."chat_report_status" AS ENUM ('open', 'reviewing', 'resolved', 'dismissed');

CREATE TYPE "public"."chat_dm_privacy" AS ENUM ('everyone', 'nobody');

CREATE TYPE "public"."chat_edit_mode" AS ENUM ('anytime', 'within_window', 'disabled');

CREATE TYPE "public"."chat_private_room_creation" AS ENUM ('registered', 'staff_only');

CREATE TYPE "public"."chat_private_room_join" AS ENUM ('password_or_invite', 'invite_only');

CREATE SEQUENCE "public"."chat_messages_seq_seq" AS bigint START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 NO CYCLE;

CREATE TABLE "public"."chat_attachments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "uploader_id" uuid,
  "storage_path" text NOT NULL,
  "mime_type" text NOT NULL,
  "size_bytes" integer NOT NULL,
  "width" integer,
  "height" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_attachments_pkey" PRIMARY KEY (id),
  CONSTRAINT "chat_attachments_storage_path_key" UNIQUE (storage_path)
);

REVOKE ALL ON TABLE "public"."chat_attachments" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_attachments" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_attachments" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_attachments" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_attachments" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_attachments" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_attachments" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_attachments" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_attachments" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_attachments" TO "authenticated";

ALTER TABLE "public"."chat_attachments" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_conversation_members" (
  "conversation_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "hidden_at" timestamp with time zone,
  CONSTRAINT "chat_conversation_members_pkey" PRIMARY KEY (conversation_id, user_id)
);

REVOKE ALL ON TABLE "public"."chat_conversation_members" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_conversation_members" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_conversation_members" TO "authenticated";

ALTER TABLE "public"."chat_conversation_members" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_conversations" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "pair_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_message_at" timestamp with time zone,
  CONSTRAINT "chat_conversations_pair_key_key" UNIQUE (pair_key),
  CONSTRAINT "chat_conversations_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_conversations" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_conversations" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_conversations" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_conversations" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_conversations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_conversations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_conversations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_conversations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_conversations" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_conversations" TO "authenticated";

ALTER TABLE "public"."chat_conversations" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_dm_blocks" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "blocker_user_id" uuid,
  "blocker_guest_id" uuid,
  "blocked_user_id" uuid,
  "blocked_guest_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_dm_blocks_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_dm_blocks" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."chat_dm_blocks" TO "anon";

GRANT REFERENCES ON TABLE "public"."chat_dm_blocks" TO "anon";

GRANT TRIGGER ON TABLE "public"."chat_dm_blocks" TO "anon";

GRANT MAINTAIN ON TABLE "public"."chat_dm_blocks" TO "anon";

GRANT TRUNCATE ON TABLE "public"."chat_dm_blocks" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."chat_dm_blocks" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."chat_dm_blocks" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."chat_dm_blocks" TO "authenticated";

GRANT INSERT ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_dm_blocks" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_dm_blocks" TO "service_role";

ALTER TABLE "public"."chat_dm_blocks" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_guest_claims" (
  "guest_session_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "conversations_moved" integer DEFAULT 0 NOT NULL,
  "claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_guest_claims_pkey" PRIMARY KEY (guest_session_id)
);

REVOKE ALL ON TABLE "public"."chat_guest_claims" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."chat_guest_claims" TO "anon";

GRANT REFERENCES ON TABLE "public"."chat_guest_claims" TO "anon";

GRANT TRIGGER ON TABLE "public"."chat_guest_claims" TO "anon";

GRANT MAINTAIN ON TABLE "public"."chat_guest_claims" TO "anon";

GRANT TRUNCATE ON TABLE "public"."chat_guest_claims" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."chat_guest_claims" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."chat_guest_claims" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."chat_guest_claims" TO "authenticated";

GRANT INSERT ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_guest_claims" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_guest_claims" TO "service_role";

ALTER TABLE "public"."chat_guest_claims" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_guest_conversation_members" (
  "conversation_id" uuid NOT NULL,
  "guest_session_id" uuid NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "hidden_at" timestamp with time zone,
  "last_read_seq" bigint DEFAULT 0 NOT NULL,
  "read_at" timestamp with time zone,
  CONSTRAINT "chat_guest_conversation_members_pkey" PRIMARY KEY (conversation_id, guest_session_id)
);

REVOKE ALL ON TABLE "public"."chat_guest_conversation_members" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."chat_guest_conversation_members" TO "anon";

GRANT REFERENCES ON TABLE "public"."chat_guest_conversation_members" TO "anon";

GRANT TRIGGER ON TABLE "public"."chat_guest_conversation_members" TO "anon";

GRANT MAINTAIN ON TABLE "public"."chat_guest_conversation_members" TO "anon";

GRANT TRUNCATE ON TABLE "public"."chat_guest_conversation_members" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."chat_guest_conversation_members" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."chat_guest_conversation_members" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."chat_guest_conversation_members" TO "authenticated";

GRANT INSERT ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_guest_conversation_members" TO "service_role";

ALTER TABLE "public"."chat_guest_conversation_members" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_guest_sessions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL,
  "nickname" text NOT NULL,
  "gender" text,
  "ip_hash" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone DEFAULT (now() + '24:00:00'::interval) NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "chat_guest_sessions_pkey" PRIMARY KEY (id),
  CONSTRAINT "chat_guest_sessions_token_hash_key" UNIQUE (token_hash)
);

REVOKE ALL ON TABLE "public"."chat_guest_sessions" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_guest_sessions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_guest_sessions" TO "service_role";

ALTER TABLE "public"."chat_guest_sessions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_message_reactions" (
  "message_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "emoji" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_message_reactions_pkey" PRIMARY KEY (message_id, user_id, emoji)
);

REVOKE ALL ON TABLE "public"."chat_message_reactions" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_message_reactions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_message_reactions" TO "authenticated";

ALTER TABLE "public"."chat_message_reactions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_messages" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "seq" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "room_id" uuid,
  "conversation_id" uuid,
  "sender_user_id" uuid,
  "sender_guest_id" uuid,
  "sender_name" text NOT NULL,
  "sender_avatar_url" text,
  "client_message_id" uuid NOT NULL,
  "kind" text DEFAULT 'text'::text NOT NULL,
  "body" text,
  "reply_to_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "edited_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "deleted_by" uuid,
  CONSTRAINT "chat_messages_pkey" PRIMARY KEY (id),
  CONSTRAINT "chat_messages_seq_key" UNIQUE (seq)
);

REVOKE ALL ON TABLE "public"."chat_messages" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_messages" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_messages" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_messages" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_messages" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_messages" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_messages" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_messages" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_messages" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_messages" TO "authenticated";

ALTER TABLE "public"."chat_messages" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_messaging_permission_audit" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "target_type" text NOT NULL,
  "target_id" uuid NOT NULL,
  "permission" text NOT NULL,
  "old_allowed" boolean NOT NULL,
  "new_allowed" boolean NOT NULL,
  "admin_id" uuid NOT NULL,
  "reason" text DEFAULT ''::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_messaging_permission_audit_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_messaging_permission_audit" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permission_audit" TO "anon";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permission_audit" TO "anon";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permission_audit" TO "anon";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permission_audit" TO "anon";

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permission_audit" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permission_audit" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permission_audit" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permission_audit" TO "authenticated";

GRANT INSERT ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permission_audit" TO "service_role";

ALTER TABLE "public"."chat_messaging_permission_audit" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_messaging_permissions" (
  "target_type" text NOT NULL,
  "target_id" uuid NOT NULL,
  "lobby_allowed" boolean DEFAULT true NOT NULL,
  "dm_allowed" boolean DEFAULT true NOT NULL,
  "reason" text DEFAULT ''::text NOT NULL,
  "version" integer DEFAULT 0 NOT NULL,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_messaging_permissions_pkey" PRIMARY KEY (target_type, target_id)
);

REVOKE ALL ON TABLE "public"."chat_messaging_permissions" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permissions" TO "anon";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permissions" TO "anon";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permissions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permissions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permissions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permissions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permissions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permissions" TO "authenticated";

GRANT INSERT ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_messaging_permissions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_messaging_permissions" TO "service_role";

ALTER TABLE "public"."chat_messaging_permissions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_moderation_actions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "room_id" uuid,
  "target_user_id" uuid,
  "target_guest_id" uuid,
  "message_id" uuid,
  "actor_user_id" uuid,
  "action" chat_mod_action NOT NULL,
  "reason" text,
  "expires_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_moderation_actions_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_moderation_actions" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_moderation_actions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_moderation_actions" TO "authenticated";

ALTER TABLE "public"."chat_moderation_actions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_rate_buckets" (
  "bucket_key" text NOT NULL,
  "window_start" timestamp with time zone NOT NULL,
  "hits" integer NOT NULL,
  CONSTRAINT "chat_rate_buckets_pkey" PRIMARY KEY (bucket_key)
);

REVOKE ALL ON TABLE "public"."chat_rate_buckets" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_rate_buckets" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_rate_buckets" TO "service_role";

ALTER TABLE "public"."chat_rate_buckets" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_rate_limit_settings" (
  "action" text NOT NULL,
  "max_count" integer NOT NULL,
  "window_seconds" integer NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  CONSTRAINT "chat_rate_limit_settings_pkey" PRIMARY KEY (action)
);

REVOKE ALL ON TABLE "public"."chat_rate_limit_settings" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_rate_limit_settings" TO "service_role";

ALTER TABLE "public"."chat_rate_limit_settings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_read_pointers" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "room_id" uuid,
  "conversation_id" uuid,
  "last_read_seq" bigint DEFAULT 0 NOT NULL,
  "read_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_read_pointers_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_read_pointers" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_read_pointers" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_read_pointers" TO "authenticated";

ALTER TABLE "public"."chat_read_pointers" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_reports" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid,
  "reported_user_id" uuid,
  "reported_guest_id" uuid,
  "reporter_user_id" uuid NOT NULL,
  "reason" text NOT NULL,
  "status" chat_report_status DEFAULT 'open'::chat_report_status NOT NULL,
  "handled_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_at" timestamp with time zone,
  CONSTRAINT "chat_reports_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_reports" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_reports" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_reports" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_reports" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_reports" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_reports" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_reports" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_reports" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_reports" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_reports" TO "authenticated";

ALTER TABLE "public"."chat_reports" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_restrictions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "kind" chat_restriction NOT NULL,
  "room_id" uuid,
  "user_id" uuid,
  "guest_session_id" uuid,
  "reason" text,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  CONSTRAINT "chat_restrictions_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_restrictions" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_restrictions" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_restrictions" TO "authenticated";

ALTER TABLE "public"."chat_restrictions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_room_members" (
  "room_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" chat_room_role DEFAULT 'member'::chat_room_role NOT NULL,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_room_members_pkey" PRIMARY KEY (room_id, user_id)
);

REVOKE ALL ON TABLE "public"."chat_room_members" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_room_members" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_room_members" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_room_members" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_room_members" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_room_members" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_room_members" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_room_members" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_room_members" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_room_members" TO "authenticated";

ALTER TABLE "public"."chat_room_members" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_room_secrets" (
  "room_id" uuid NOT NULL,
  "password_hash" text NOT NULL,
  CONSTRAINT "chat_room_secrets_pkey" PRIMARY KEY (room_id)
);

REVOKE ALL ON TABLE "public"."chat_room_secrets" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_room_secrets" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_room_secrets" TO "service_role";

ALTER TABLE "public"."chat_room_secrets" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_rooms" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "topic" text,
  "visibility" chat_room_visibility DEFAULT 'public'::chat_room_visibility NOT NULL,
  "is_lobby" boolean DEFAULT false NOT NULL,
  "allow_guests" boolean DEFAULT true NOT NULL,
  "owner_id" uuid,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  CONSTRAINT "chat_rooms_pkey" PRIMARY KEY (id),
  CONSTRAINT "chat_rooms_slug_key" UNIQUE (slug)
);

REVOKE ALL ON TABLE "public"."chat_rooms" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_rooms" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_rooms" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_rooms" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_rooms" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_rooms" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_rooms" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_rooms" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_rooms" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_rooms" TO "anon";

GRANT SELECT ON TABLE "public"."chat_rooms" TO "authenticated";

ALTER TABLE "public"."chat_rooms" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_settings" (
  "id" boolean DEFAULT true NOT NULL,
  "guest_session_hours" integer DEFAULT 24 NOT NULL,
  "kick_minutes" integer DEFAULT 10 NOT NULL,
  "message_edit_mode" chat_edit_mode DEFAULT 'anytime'::chat_edit_mode NOT NULL,
  "message_edit_window_minutes" integer DEFAULT 15 NOT NULL,
  "guest_access_enabled" boolean DEFAULT true NOT NULL,
  "new_public_rooms_allow_guests" boolean DEFAULT true NOT NULL,
  "dm_allow_nobody_option" boolean DEFAULT true NOT NULL,
  "dm_default_privacy" chat_dm_privacy DEFAULT 'everyone'::chat_dm_privacy NOT NULL,
  "private_room_creation" chat_private_room_creation DEFAULT 'registered'::chat_private_room_creation NOT NULL,
  "private_room_join" chat_private_room_join DEFAULT 'password_or_invite'::chat_private_room_join NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  CONSTRAINT "chat_settings_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_settings" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_settings" TO "service_role";

ALTER TABLE "public"."chat_settings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_settings_audit" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "changed_by" uuid,
  "changed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "setting" text NOT NULL,
  "old_value" jsonb,
  "new_value" jsonb,
  CONSTRAINT "chat_settings_audit_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."chat_settings_audit" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_settings_audit" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_settings_audit" TO "service_role";

ALTER TABLE "public"."chat_settings_audit" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_user_blocks" (
  "blocker_id" uuid NOT NULL,
  "blocked_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_user_blocks_pkey" PRIMARY KEY (blocker_id, blocked_id)
);

REVOKE ALL ON TABLE "public"."chat_user_blocks" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_user_blocks" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_blocks" TO "authenticated";

ALTER TABLE "public"."chat_user_blocks" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_user_presence" (
  "presence_key" text NOT NULL,
  "user_id" uuid,
  "guest_session_id" uuid,
  "display_name" text NOT NULL,
  "avatar_url" text,
  "gender" text,
  "room_id" uuid,
  "status" text DEFAULT 'online'::text NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_user_presence_pkey" PRIMARY KEY (presence_key)
);

REVOKE ALL ON TABLE "public"."chat_user_presence" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_user_presence" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_presence" TO "authenticated";

ALTER TABLE "public"."chat_user_presence" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."chat_user_settings" (
  "user_id" uuid NOT NULL,
  "dm_privacy" chat_dm_privacy DEFAULT 'everyone'::chat_dm_privacy NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chat_user_settings_pkey" PRIMARY KEY (user_id)
);

REVOKE ALL ON TABLE "public"."chat_user_settings" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."chat_user_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."chat_user_settings" TO "authenticated";

ALTER TABLE "public"."chat_user_settings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."dashboard_visibility" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid,
  "guest_session_id" uuid,
  "group_visible" boolean DEFAULT true NOT NULL,
  "radio_visible" boolean DEFAULT true NOT NULL,
  "competition_visible" boolean DEFAULT true NOT NULL,
  "highlights_visible" boolean DEFAULT true NOT NULL,
  "community_visible" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dashboard_visibility_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."dashboard_visibility" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."dashboard_visibility" TO "anon";

GRANT REFERENCES ON TABLE "public"."dashboard_visibility" TO "anon";

GRANT TRIGGER ON TABLE "public"."dashboard_visibility" TO "anon";

GRANT MAINTAIN ON TABLE "public"."dashboard_visibility" TO "anon";

GRANT TRUNCATE ON TABLE "public"."dashboard_visibility" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."dashboard_visibility" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."dashboard_visibility" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."dashboard_visibility" TO "authenticated";

GRANT INSERT ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT SELECT ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT UPDATE ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT DELETE ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT REFERENCES ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT TRIGGER ON TABLE "public"."dashboard_visibility" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."dashboard_visibility" TO "service_role";

ALTER TABLE "public"."dashboard_visibility" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."profiles" (
  "id" uuid NOT NULL,
  "username" text,
  "display_name" text NOT NULL,
  "avatar_url" text,
  "gender" text,
  "bio" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_username_key" UNIQUE (username)
);

REVOKE ALL ON TABLE "public"."profiles" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."profiles" TO "service_role";

GRANT SELECT ON TABLE "public"."profiles" TO "service_role";

GRANT UPDATE ON TABLE "public"."profiles" TO "service_role";

GRANT DELETE ON TABLE "public"."profiles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."profiles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."profiles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."profiles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."profiles" TO "service_role";

GRANT SELECT ON TABLE "public"."profiles" TO "authenticated";

ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_audit" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "target_id" uuid,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_audit_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_audit" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."social_audit" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_audit" TO "service_role";

GRANT DELETE ON TABLE "public"."social_audit" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_audit" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_audit" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_audit" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."social_audit" TO "authenticated";

ALTER TABLE "public"."social_audit" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_community_roles" (
  "community_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_community_roles_pkey" PRIMARY KEY (community_id, user_id)
);

REVOKE ALL ON TABLE "public"."social_community_roles" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_community_roles" TO "service_role";

GRANT SELECT ON TABLE "public"."social_community_roles" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_community_roles" TO "service_role";

GRANT DELETE ON TABLE "public"."social_community_roles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_community_roles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_community_roles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_community_roles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_community_roles" TO "service_role";

GRANT SELECT ON TABLE "public"."social_community_roles" TO "authenticated";

ALTER TABLE "public"."social_community_roles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_competition_maintenance" (
  "id" boolean DEFAULT true NOT NULL,
  "locked" boolean DEFAULT false NOT NULL,
  "locked_at" timestamp with time zone,
  "note" text DEFAULT ''::text NOT NULL,
  CONSTRAINT "social_competition_maintenance_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_competition_maintenance" FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE "public"."social_competition_maintenance" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_competition_maintenance" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_competition_maintenance" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_competition_maintenance" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_competition_maintenance" TO "service_role";

ALTER TABLE "public"."social_competition_maintenance" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_competition_results" (
  "competition_id" uuid NOT NULL,
  "place" integer NOT NULL,
  "submission_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "awarded_xp" integer NOT NULL,
  "method" text NOT NULL,
  "finalized_by" uuid,
  "finalized_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_competition_results_competition_id_user_id_key" UNIQUE (competition_id, user_id),
  CONSTRAINT "social_competition_results_pkey" PRIMARY KEY (competition_id, place),
  CONSTRAINT "social_competition_results_submission_id_key" UNIQUE (submission_id)
);

REVOKE ALL ON TABLE "public"."social_competition_results" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."social_competition_results" TO "anon";

GRANT REFERENCES ON TABLE "public"."social_competition_results" TO "anon";

GRANT TRIGGER ON TABLE "public"."social_competition_results" TO "anon";

GRANT MAINTAIN ON TABLE "public"."social_competition_results" TO "anon";

GRANT SELECT ON TABLE "public"."social_competition_results" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."social_competition_results" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."social_competition_results" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."social_competition_results" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."social_competition_results" TO "authenticated";

GRANT INSERT ON TABLE "public"."social_competition_results" TO "service_role";

GRANT SELECT ON TABLE "public"."social_competition_results" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_competition_results" TO "service_role";

GRANT DELETE ON TABLE "public"."social_competition_results" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_competition_results" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_competition_results" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_competition_results" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_competition_results" TO "service_role";

ALTER TABLE "public"."social_competition_results" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_competition_settings" (
  "competition_id" uuid NOT NULL,
  "entry_type" text DEFAULT 'text'::text NOT NULL,
  "result_mode" text DEFAULT 'votes'::text NOT NULL,
  "rules" text DEFAULT ''::text NOT NULL,
  "max_participants" integer,
  "winner_count" integer DEFAULT 3 NOT NULL,
  "entry_xp" integer DEFAULT 250 NOT NULL,
  "first_xp" integer DEFAULT 5000 NOT NULL,
  "second_xp" integer DEFAULT 3000 NOT NULL,
  "third_xp" integer DEFAULT 2000 NOT NULL,
  "likes_mission_xp" integer DEFAULT 300 NOT NULL,
  "featured" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  CONSTRAINT "social_competition_settings_pkey" PRIMARY KEY (competition_id)
);

REVOKE ALL ON TABLE "public"."social_competition_settings" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."social_competition_settings" TO "anon";

GRANT REFERENCES ON TABLE "public"."social_competition_settings" TO "anon";

GRANT TRIGGER ON TABLE "public"."social_competition_settings" TO "anon";

GRANT MAINTAIN ON TABLE "public"."social_competition_settings" TO "anon";

GRANT SELECT ON TABLE "public"."social_competition_settings" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."social_competition_settings" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."social_competition_settings" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."social_competition_settings" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."social_competition_settings" TO "authenticated";

GRANT INSERT ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_competition_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_competition_settings" TO "service_role";

ALTER TABLE "public"."social_competition_settings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_configuration" (
  "key" text NOT NULL,
  "value" boolean NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  CONSTRAINT "social_configuration_pkey" PRIMARY KEY (key)
);

REVOKE ALL ON TABLE "public"."social_configuration" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_configuration" TO "service_role";

GRANT SELECT ON TABLE "public"."social_configuration" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_configuration" TO "service_role";

GRANT DELETE ON TABLE "public"."social_configuration" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_configuration" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_configuration" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_configuration" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_configuration" TO "service_role";

GRANT SELECT ON TABLE "public"."social_configuration" TO "authenticated";

ALTER TABLE "public"."social_configuration" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_entries" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "kind" text NOT NULL,
  "title" text DEFAULT ''::text NOT NULL,
  "body" text NOT NULL,
  "author_id" uuid,
  "author_name" text NOT NULL,
  "status" text DEFAULT 'published'::text NOT NULL,
  "category" text DEFAULT ''::text NOT NULL,
  "language" text DEFAULT ''::text NOT NULL,
  "community_id" uuid,
  "parent_id" uuid,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "reward" integer DEFAULT 0 NOT NULL,
  "winner_id" uuid,
  "image_path" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "background_id" text,
  CONSTRAINT "social_entries_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_entries" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_entries" TO "service_role";

GRANT SELECT ON TABLE "public"."social_entries" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_entries" TO "service_role";

GRANT DELETE ON TABLE "public"."social_entries" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_entries" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_entries" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_entries" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_entries" TO "service_role";

GRANT SELECT ON TABLE "public"."social_entries" TO "authenticated";

ALTER TABLE "public"."social_entries" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_entry_owners" (
  "entry_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  CONSTRAINT "social_entry_owners_pkey" PRIMARY KEY (entry_id)
);

REVOKE ALL ON TABLE "public"."social_entry_owners" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT SELECT ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT DELETE ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_entry_owners" TO "service_role";

GRANT SELECT ON TABLE "public"."social_entry_owners" TO "authenticated";

ALTER TABLE "public"."social_entry_owners" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_friendships" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "requester_id" uuid NOT NULL,
  "recipient_id" uuid NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_friendships_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_friendships" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_friendships" TO "service_role";

GRANT SELECT ON TABLE "public"."social_friendships" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_friendships" TO "service_role";

GRANT DELETE ON TABLE "public"."social_friendships" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_friendships" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_friendships" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_friendships" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_friendships" TO "service_role";

GRANT SELECT ON TABLE "public"."social_friendships" TO "authenticated";

ALTER TABLE "public"."social_friendships" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_interactions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "entry_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "body" text DEFAULT ''::text NOT NULL,
  "author_name" text DEFAULT ''::text NOT NULL,
  "parent_id" uuid,
  "competition_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_interactions_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_interactions" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_interactions" TO "service_role";

GRANT SELECT ON TABLE "public"."social_interactions" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_interactions" TO "service_role";

GRANT DELETE ON TABLE "public"."social_interactions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_interactions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_interactions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_interactions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_interactions" TO "service_role";

GRANT SELECT ON TABLE "public"."social_interactions" TO "authenticated";

ALTER TABLE "public"."social_interactions" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_ledger" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "amount" bigint NOT NULL,
  "currency" text NOT NULL,
  "reason" text NOT NULL,
  "request_id" uuid NOT NULL,
  "event_key" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_ledger_actor_id_user_id_currency_request_id_key" UNIQUE (actor_id, user_id, currency, request_id),
  CONSTRAINT "social_ledger_event_key_key" UNIQUE (event_key),
  CONSTRAINT "social_ledger_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_ledger" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_ledger" TO "service_role";

GRANT SELECT ON TABLE "public"."social_ledger" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_ledger" TO "service_role";

GRANT DELETE ON TABLE "public"."social_ledger" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_ledger" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_ledger" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_ledger" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_ledger" TO "service_role";

GRANT SELECT ON TABLE "public"."social_ledger" TO "authenticated";

ALTER TABLE "public"."social_ledger" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_notifications" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "link" text,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_notifications_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."social_notifications" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_notifications" TO "service_role";

GRANT SELECT ON TABLE "public"."social_notifications" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_notifications" TO "service_role";

GRANT DELETE ON TABLE "public"."social_notifications" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_notifications" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_notifications" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_notifications" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_notifications" TO "service_role";

GRANT SELECT ON TABLE "public"."social_notifications" TO "authenticated";

ALTER TABLE "public"."social_notifications" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_preferences" (
  "user_id" uuid NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_preferences_pkey" PRIMARY KEY (user_id)
);

REVOKE ALL ON TABLE "public"."social_preferences" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_preferences" TO "service_role";

GRANT SELECT ON TABLE "public"."social_preferences" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_preferences" TO "service_role";

GRANT DELETE ON TABLE "public"."social_preferences" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_preferences" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_preferences" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_preferences" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_preferences" TO "service_role";

GRANT SELECT ON TABLE "public"."social_preferences" TO "authenticated";

ALTER TABLE "public"."social_preferences" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_rate_windows" (
  "actor_id" uuid NOT NULL,
  "window_start" timestamp with time zone NOT NULL,
  "hits" integer NOT NULL,
  CONSTRAINT "social_rate_windows_pkey" PRIMARY KEY (actor_id, window_start)
);

REVOKE ALL ON TABLE "public"."social_rate_windows" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT SELECT ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT DELETE ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_rate_windows" TO "service_role";

GRANT SELECT ON TABLE "public"."social_rate_windows" TO "authenticated";

ALTER TABLE "public"."social_rate_windows" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_requests" (
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "payload_hash" text NOT NULL,
  "result" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_requests_pkey" PRIMARY KEY (actor_id, request_id)
);

REVOKE ALL ON TABLE "public"."social_requests" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."social_requests" TO "service_role";

GRANT SELECT ON TABLE "public"."social_requests" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_requests" TO "service_role";

GRANT DELETE ON TABLE "public"."social_requests" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_requests" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_requests" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_requests" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_requests" TO "service_role";

GRANT SELECT ON TABLE "public"."social_requests" TO "authenticated";

ALTER TABLE "public"."social_requests" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."social_user_badges" (
  "user_id" uuid NOT NULL,
  "badge" text NOT NULL,
  "earned_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "social_user_badges_pkey" PRIMARY KEY (user_id, badge)
);

REVOKE ALL ON TABLE "public"."social_user_badges" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."social_user_badges" TO "anon";

GRANT REFERENCES ON TABLE "public"."social_user_badges" TO "anon";

GRANT TRIGGER ON TABLE "public"."social_user_badges" TO "anon";

GRANT MAINTAIN ON TABLE "public"."social_user_badges" TO "anon";

GRANT SELECT ON TABLE "public"."social_user_badges" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."social_user_badges" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."social_user_badges" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."social_user_badges" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."social_user_badges" TO "authenticated";

GRANT INSERT ON TABLE "public"."social_user_badges" TO "service_role";

GRANT SELECT ON TABLE "public"."social_user_badges" TO "service_role";

GRANT UPDATE ON TABLE "public"."social_user_badges" TO "service_role";

GRANT DELETE ON TABLE "public"."social_user_badges" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."social_user_badges" TO "service_role";

GRANT REFERENCES ON TABLE "public"."social_user_badges" TO "service_role";

GRANT TRIGGER ON TABLE "public"."social_user_badges" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."social_user_badges" TO "service_role";

ALTER TABLE "public"."social_user_badges" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."system_config_admins" (
  "user_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "system_config_admins_pkey" PRIMARY KEY (user_id)
);

REVOKE ALL ON TABLE "public"."system_config_admins" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."system_config_admins" TO "anon";

GRANT REFERENCES ON TABLE "public"."system_config_admins" TO "anon";

GRANT TRIGGER ON TABLE "public"."system_config_admins" TO "anon";

GRANT MAINTAIN ON TABLE "public"."system_config_admins" TO "anon";

GRANT SELECT ON TABLE "public"."system_config_admins" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."system_config_admins" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."system_config_admins" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."system_config_admins" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."system_config_admins" TO "authenticated";

GRANT INSERT ON TABLE "public"."system_config_admins" TO "service_role";

GRANT SELECT ON TABLE "public"."system_config_admins" TO "service_role";

GRANT UPDATE ON TABLE "public"."system_config_admins" TO "service_role";

GRANT DELETE ON TABLE "public"."system_config_admins" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."system_config_admins" TO "service_role";

GRANT REFERENCES ON TABLE "public"."system_config_admins" TO "service_role";

GRANT TRIGGER ON TABLE "public"."system_config_admins" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."system_config_admins" TO "service_role";

ALTER TABLE "public"."system_config_admins" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."system_configuration_audit" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "administrator_id" uuid NOT NULL,
  "action" text NOT NULL,
  "integration_identifier" text NOT NULL,
  "changed_names" text[] DEFAULT '{}'::text[] NOT NULL,
  "success" boolean NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "system_configuration_audit_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."system_configuration_audit" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."system_configuration_audit" TO "anon";

GRANT REFERENCES ON TABLE "public"."system_configuration_audit" TO "anon";

GRANT TRIGGER ON TABLE "public"."system_configuration_audit" TO "anon";

GRANT MAINTAIN ON TABLE "public"."system_configuration_audit" TO "anon";

GRANT SELECT ON TABLE "public"."system_configuration_audit" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."system_configuration_audit" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."system_configuration_audit" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."system_configuration_audit" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."system_configuration_audit" TO "authenticated";

GRANT INSERT ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT UPDATE ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT DELETE ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT REFERENCES ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT TRIGGER ON TABLE "public"."system_configuration_audit" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."system_configuration_audit" TO "service_role";

ALTER TABLE "public"."system_configuration_audit" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."system_integrations" (
  "identifier" text NOT NULL,
  "integration_type" text NOT NULL,
  "display_name" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "public_configuration" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "connection_status" text DEFAULT 'configuration_required'::text NOT NULL,
  "last_tested_at" timestamp with time zone,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "system_integrations_pkey" PRIMARY KEY (identifier)
);

REVOKE ALL ON TABLE "public"."system_integrations" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."system_integrations" TO "anon";

GRANT REFERENCES ON TABLE "public"."system_integrations" TO "anon";

GRANT TRIGGER ON TABLE "public"."system_integrations" TO "anon";

GRANT MAINTAIN ON TABLE "public"."system_integrations" TO "anon";

GRANT SELECT ON TABLE "public"."system_integrations" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."system_integrations" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."system_integrations" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."system_integrations" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."system_integrations" TO "authenticated";

GRANT INSERT ON TABLE "public"."system_integrations" TO "service_role";

GRANT SELECT ON TABLE "public"."system_integrations" TO "service_role";

GRANT UPDATE ON TABLE "public"."system_integrations" TO "service_role";

GRANT DELETE ON TABLE "public"."system_integrations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."system_integrations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."system_integrations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."system_integrations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."system_integrations" TO "service_role";

ALTER TABLE "public"."system_integrations" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."system_runtime_settings" (
  "key" text NOT NULL,
  "value" jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "system_runtime_settings_pkey" PRIMARY KEY (key)
);

REVOKE ALL ON TABLE "public"."system_runtime_settings" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."system_runtime_settings" TO "anon";

GRANT REFERENCES ON TABLE "public"."system_runtime_settings" TO "anon";

GRANT TRIGGER ON TABLE "public"."system_runtime_settings" TO "anon";

GRANT MAINTAIN ON TABLE "public"."system_runtime_settings" TO "anon";

GRANT SELECT ON TABLE "public"."system_runtime_settings" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."system_runtime_settings" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."system_runtime_settings" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."system_runtime_settings" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."system_runtime_settings" TO "authenticated";

GRANT INSERT ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."system_runtime_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."system_runtime_settings" TO "service_role";

ALTER TABLE "public"."system_runtime_settings" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."system_secret_store" (
  "name" text NOT NULL,
  "ciphertext" text NOT NULL,
  "iv" text NOT NULL,
  "key_version" text DEFAULT 'v1'::text NOT NULL,
  "updated_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "system_secret_store_pkey" PRIMARY KEY (name)
);

REVOKE ALL ON TABLE "public"."system_secret_store" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."system_secret_store" TO "anon";

GRANT REFERENCES ON TABLE "public"."system_secret_store" TO "anon";

GRANT TRIGGER ON TABLE "public"."system_secret_store" TO "anon";

GRANT MAINTAIN ON TABLE "public"."system_secret_store" TO "anon";

GRANT TRUNCATE ON TABLE "public"."system_secret_store" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."system_secret_store" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."system_secret_store" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."system_secret_store" TO "authenticated";

GRANT INSERT ON TABLE "public"."system_secret_store" TO "service_role";

GRANT SELECT ON TABLE "public"."system_secret_store" TO "service_role";

GRANT UPDATE ON TABLE "public"."system_secret_store" TO "service_role";

GRANT DELETE ON TABLE "public"."system_secret_store" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."system_secret_store" TO "service_role";

GRANT REFERENCES ON TABLE "public"."system_secret_store" TO "service_role";

GRANT TRIGGER ON TABLE "public"."system_secret_store" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."system_secret_store" TO "service_role";

ALTER TABLE "public"."system_secret_store" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."user_roles" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "role" app_role NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "user_roles_pkey" PRIMARY KEY (id),
  CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, role)
);

REVOKE ALL ON TABLE "public"."user_roles" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."user_roles" TO "service_role";

GRANT SELECT ON TABLE "public"."user_roles" TO "service_role";

GRANT UPDATE ON TABLE "public"."user_roles" TO "service_role";

GRANT DELETE ON TABLE "public"."user_roles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."user_roles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."user_roles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."user_roles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."user_roles" TO "service_role";

GRANT SELECT ON TABLE "public"."user_roles" TO "authenticated";

ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."yaarzo_game_commands" (
  "room_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "yaarzo_game_commands_pkey" PRIMARY KEY (room_id, actor_id, request_id)
);

REVOKE ALL ON TABLE "public"."yaarzo_game_commands" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_commands" TO "anon";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_commands" TO "anon";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_commands" TO "anon";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_commands" TO "anon";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_commands" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_commands" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_commands" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_commands" TO "authenticated";

GRANT INSERT ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT UPDATE ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT DELETE ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_commands" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_commands" TO "service_role";

ALTER TABLE "public"."yaarzo_game_commands" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."yaarzo_game_results" (
  "match_id" uuid NOT NULL,
  "room_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "game_type" text NOT NULL,
  "placement" integer NOT NULL,
  "score" integer NOT NULL,
  "outcome" text NOT NULL,
  "completed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "yaarzo_game_results_pkey" PRIMARY KEY (match_id, user_id)
);

REVOKE ALL ON TABLE "public"."yaarzo_game_results" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_results" TO "anon";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_results" TO "anon";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_results" TO "anon";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_results" TO "anon";

GRANT SELECT ON TABLE "public"."yaarzo_game_results" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_results" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_results" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_results" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_results" TO "authenticated";

GRANT INSERT ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT UPDATE ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT DELETE ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_results" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_results" TO "service_role";

ALTER TABLE "public"."yaarzo_game_results" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."yaarzo_game_rooms" (
  "id" uuid NOT NULL,
  "version" integer DEFAULT 0 NOT NULL,
  "snapshot" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "yaarzo_game_rooms_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."yaarzo_game_rooms" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_rooms" TO "anon";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_rooms" TO "anon";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_rooms" TO "anon";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_rooms" TO "anon";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_rooms" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_rooms" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_rooms" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_rooms" TO "authenticated";

GRANT INSERT ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT UPDATE ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT DELETE ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_rooms" TO "service_role";

ALTER TABLE "public"."yaarzo_game_rooms" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."yaarzo_game_transports" (
  "user_id" uuid NOT NULL,
  "transport_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "yaarzo_game_transports_pkey" PRIMARY KEY (user_id)
);

REVOKE ALL ON TABLE "public"."yaarzo_game_transports" FROM PUBLIC, anon, authenticated, service_role;

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_transports" TO "anon";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_transports" TO "anon";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_transports" TO "anon";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_transports" TO "anon";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_transports" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_transports" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_transports" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_transports" TO "authenticated";

GRANT INSERT ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT UPDATE ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT DELETE ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT REFERENCES ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT TRIGGER ON TABLE "public"."yaarzo_game_transports" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."yaarzo_game_transports" TO "service_role";

ALTER TABLE "public"."yaarzo_game_transports" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."yaarzo_room_audit" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "room_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "target_user_id" uuid,
  "request_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "yaarzo_room_audit_pkey" PRIMARY KEY (id)
);

REVOKE ALL ON TABLE "public"."yaarzo_room_audit" FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT UPDATE ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT DELETE ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT REFERENCES ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT TRIGGER ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."yaarzo_room_audit" TO "service_role";

GRANT SELECT ON TABLE "public"."yaarzo_room_audit" TO "authenticated";

ALTER TABLE "public"."yaarzo_room_audit" ENABLE ROW LEVEL SECURITY;
