ALTER TABLE "public"."yaarzo_room_audit" ADD CONSTRAINT "yaarzo_room_audit_action_check" CHECK (action = ANY (ARRAY['edit'::text, 'transfer'::text, 'remove-member'::text]));

ALTER TABLE "public"."yaarzo_room_audit" ADD CONSTRAINT "yaarzo_room_audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."yaarzo_room_audit" ADD CONSTRAINT "yaarzo_room_audit_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id);

ALTER TABLE "public"."yaarzo_room_audit" ADD CONSTRAINT "yaarzo_room_audit_target_user_id_fkey" FOREIGN KEY (target_user_id) REFERENCES profiles(id);

CREATE INDEX yaarzo_room_audit_room ON public.yaarzo_room_audit USING btree (room_id, created_at DESC, id);

CREATE UNIQUE INDEX yaarzo_room_audit_request ON public.yaarzo_room_audit USING btree (actor_id, request_id);

ALTER TABLE "public"."social_user_badges" ADD CONSTRAINT "social_user_badges_badge_check" CHECK (badge = ANY (ARRAY['first-entry'::text, 'rising-creator'::text, 'poetry-master'::text, 'competition-champion'::text, 'three-time-winner'::text, 'seven-day-streak'::text, 'community-favourite'::text]));

ALTER TABLE "public"."social_user_badges" ADD CONSTRAINT "social_user_badges_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."social_competition_maintenance" ADD CONSTRAINT "social_competition_maintenance_id_check" CHECK (id);

ALTER TABLE "public"."social_competition_maintenance" ADD CONSTRAINT "social_competition_maintenance_note_check" CHECK (length(note) <= 200);

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_avatar_url_check" CHECK (char_length(avatar_url) <= 500);

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_bio_check" CHECK (char_length(bio) <= 280);

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_display_name_check" CHECK (char_length(display_name) >= 1 AND char_length(display_name) <= 40);

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_gender_check" CHECK (gender = ANY (ARRAY['male'::text, 'female'::text, 'other'::text]));

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_username_check" CHECK (username ~ '^[A-Za-z0-9_]{3,20}$'::text);

CREATE UNIQUE INDEX profiles_username_lower_idx ON public.profiles USING btree (lower(username)) WHERE (username IS NOT NULL);

ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."yaarzo_game_rooms" ADD CONSTRAINT "yaarzo_game_rooms_version_check" CHECK (version >= 0);

CREATE INDEX yaarzo_game_lobbies ON public.yaarzo_game_rooms USING btree (((snapshot ->> 'private'::text)), ((snapshot ->> 'status'::text)), updated_at DESC);

ALTER TABLE "public"."chat_settings" ADD CONSTRAINT "chat_settings_guest_session_hours_check" CHECK (guest_session_hours >= 1 AND guest_session_hours <= 168);

ALTER TABLE "public"."chat_settings" ADD CONSTRAINT "chat_settings_id_check" CHECK (id);

ALTER TABLE "public"."chat_settings" ADD CONSTRAINT "chat_settings_kick_minutes_check" CHECK (kick_minutes >= 1 AND kick_minutes <= 10080);

ALTER TABLE "public"."chat_settings" ADD CONSTRAINT "chat_settings_message_edit_window_minutes_check" CHECK (message_edit_window_minutes >= 1 AND message_edit_window_minutes <= 1440);

ALTER TABLE "public"."chat_settings" ADD CONSTRAINT "chat_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX chat_settings_updated_by_idx ON public.chat_settings USING btree (updated_by);

ALTER TABLE "public"."yaarzo_game_commands" ADD CONSTRAINT "yaarzo_game_commands_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."yaarzo_game_commands" ADD CONSTRAINT "yaarzo_game_commands_room_id_fkey" FOREIGN KEY (room_id) REFERENCES yaarzo_game_rooms(id);

CREATE INDEX yaarzo_game_command_actor ON public.yaarzo_game_commands USING btree (actor_id);

ALTER TABLE "public"."chat_rate_limit_settings" ADD CONSTRAINT "chat_rate_limit_settings_action_check" CHECK (action = ANY (ARRAY['message'::text, 'guest_session_ip'::text, 'room_create'::text, 'private_room_join'::text, 'dm_create'::text, 'report'::text, 'reaction'::text]));

ALTER TABLE "public"."chat_rate_limit_settings" ADD CONSTRAINT "chat_rate_limit_settings_max_count_check" CHECK (max_count >= 1 AND max_count <= 10000);

ALTER TABLE "public"."chat_rate_limit_settings" ADD CONSTRAINT "chat_rate_limit_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_rate_limit_settings" ADD CONSTRAINT "chat_rate_limit_settings_window_seconds_check" CHECK (window_seconds >= 1 AND window_seconds <= 86400);

CREATE INDEX chat_rate_limit_settings_updated_by_idx ON public.chat_rate_limit_settings USING btree (updated_by);

ALTER TABLE "public"."chat_settings_audit" ADD CONSTRAINT "chat_settings_audit_changed_by_fkey" FOREIGN KEY (changed_by) REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX chat_settings_audit_changed_idx ON public.chat_settings_audit USING btree (changed_at DESC);

CREATE INDEX chat_settings_audit_changed_by_idx ON public.chat_settings_audit USING btree (changed_by);

ALTER TABLE "public"."yaarzo_game_results" ADD CONSTRAINT "yaarzo_game_results_game_type_check" CHECK (game_type = ANY (ARRAY['LUDO'::text, 'UNO'::text, 'MONOPOLY'::text, 'SNAKES_LADDERS'::text]));

ALTER TABLE "public"."yaarzo_game_results" ADD CONSTRAINT "yaarzo_game_results_outcome_check" CHECK (outcome = ANY (ARRAY['win'::text, 'loss'::text, 'draw'::text]));

ALTER TABLE "public"."yaarzo_game_results" ADD CONSTRAINT "yaarzo_game_results_placement_check" CHECK (placement >= 1 AND placement <= 6);

ALTER TABLE "public"."yaarzo_game_results" ADD CONSTRAINT "yaarzo_game_results_room_id_fkey" FOREIGN KEY (room_id) REFERENCES yaarzo_game_rooms(id);

ALTER TABLE "public"."yaarzo_game_results" ADD CONSTRAINT "yaarzo_game_results_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

CREATE INDEX yaarzo_game_history ON public.yaarzo_game_results USING btree (user_id, completed_at DESC);

CREATE INDEX yaarzo_game_result_room ON public.yaarzo_game_results USING btree (room_id);

CREATE INDEX yaarzo_game_result_type ON public.yaarzo_game_results USING btree (game_type, user_id);

ALTER TABLE "public"."chat_user_settings" ADD CONSTRAINT "chat_user_settings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."yaarzo_game_transports" ADD CONSTRAINT "yaarzo_game_transports_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

ALTER TABLE "public"."chat_rate_buckets" ADD CONSTRAINT "chat_rate_buckets_bucket_key_check" CHECK (char_length(bucket_key) <= 200);

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_check" CHECK (visibility = 'public'::chat_room_visibility OR allow_guests = false);

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_description_check" CHECK (char_length(description) <= 280);

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_name_check" CHECK (char_length(name) >= 2 AND char_length(name) <= 60);

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_slug_check" CHECK (slug ~ '^[a-z0-9-]{2,40}$'::text);

ALTER TABLE "public"."chat_rooms" ADD CONSTRAINT "chat_rooms_topic_check" CHECK (char_length(topic) <= 140);

CREATE INDEX chat_rooms_owner_idx ON public.chat_rooms USING btree (owner_id);

CREATE INDEX chat_rooms_list_idx ON public.chat_rooms USING btree (visibility, sort_order) WHERE (archived_at IS NULL);

ALTER TABLE "public"."chat_guest_sessions" ADD CONSTRAINT "chat_guest_sessions_gender_check" CHECK (gender = ANY (ARRAY['male'::text, 'female'::text, 'other'::text]));

ALTER TABLE "public"."chat_guest_sessions" ADD CONSTRAINT "chat_guest_sessions_nickname_check" CHECK (nickname ~ '^[A-Za-z0-9_ ]{2,24}$'::text);

ALTER TABLE "public"."chat_guest_sessions" ADD CONSTRAINT "chat_guest_sessions_token_hash_check" CHECK (token_hash ~ '^[0-9a-f]{64}$'::text);

CREATE UNIQUE INDEX chat_guest_sessions_active_nick ON public.chat_guest_sessions USING btree (lower(nickname)) WHERE (revoked_at IS NULL);

CREATE INDEX chat_guest_sessions_expires_idx ON public.chat_guest_sessions USING btree (expires_at) WHERE (revoked_at IS NULL);

ALTER TABLE "public"."chat_room_secrets" ADD CONSTRAINT "chat_room_secrets_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_room_members" ADD CONSTRAINT "chat_room_members_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_room_members" ADD CONSTRAINT "chat_room_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_room_members_user_idx ON public.chat_room_members USING btree (user_id, room_id);

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_check" CHECK ((user_id IS NULL) <> (guest_session_id IS NULL));

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_guest_session_id_fkey" FOREIGN KEY (guest_session_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_reason_check" CHECK (char_length(reason) <= 500);

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_restrictions" ADD CONSTRAINT "chat_restrictions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_restrictions_user_idx ON public.chat_restrictions USING btree (user_id, kind) WHERE (revoked_at IS NULL);

CREATE INDEX chat_restrictions_guest_idx ON public.chat_restrictions USING btree (guest_session_id, kind) WHERE (revoked_at IS NULL);

CREATE INDEX chat_restrictions_room_idx ON public.chat_restrictions USING btree (room_id);

CREATE INDEX chat_restrictions_created_by_idx ON public.chat_restrictions USING btree (created_by);

ALTER TABLE "public"."system_config_admins" ADD CONSTRAINT "system_config_admins_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_conversation_members" ADD CONSTRAINT "chat_conversation_members_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_conversation_members" ADD CONSTRAINT "chat_conversation_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_conversation_members_user_idx ON public.chat_conversation_members USING btree (user_id, conversation_id);

ALTER TABLE "public"."chat_user_blocks" ADD CONSTRAINT "chat_user_blocks_blocked_id_fkey" FOREIGN KEY (blocked_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_user_blocks" ADD CONSTRAINT "chat_user_blocks_blocker_id_fkey" FOREIGN KEY (blocker_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_user_blocks" ADD CONSTRAINT "chat_user_blocks_check" CHECK (blocker_id <> blocked_id);

CREATE INDEX chat_user_blocks_blocked_idx ON public.chat_user_blocks USING btree (blocked_id);

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_body_check" CHECK (char_length(body) <= 2000);

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_check" CHECK ((room_id IS NULL) <> (conversation_id IS NULL));

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_deleted_by_fkey" FOREIGN KEY (deleted_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_kind_check" CHECK (kind = ANY (ARRAY['text'::text, 'image'::text, 'system'::text]));

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_reply_to_id_fkey" FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_sender_guest_id_fkey" FOREIGN KEY (sender_guest_id) REFERENCES chat_guest_sessions(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_sender_name_check" CHECK (char_length(sender_name) >= 1 AND char_length(sender_name) <= 40);

ALTER TABLE "public"."chat_messages" ADD CONSTRAINT "chat_messages_sender_user_id_fkey" FOREIGN KEY (sender_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX chat_messages_user_idem ON public.chat_messages USING btree (sender_user_id, client_message_id) WHERE (sender_user_id IS NOT NULL);

CREATE UNIQUE INDEX chat_messages_guest_idem ON public.chat_messages USING btree (sender_guest_id, client_message_id) WHERE (sender_guest_id IS NOT NULL);

CREATE INDEX chat_messages_room_seq ON public.chat_messages USING btree (room_id, seq DESC) WHERE (room_id IS NOT NULL);

CREATE INDEX chat_messages_conv_seq ON public.chat_messages USING btree (conversation_id, seq DESC) WHERE (conversation_id IS NOT NULL);

CREATE INDEX chat_messages_reply_idx ON public.chat_messages USING btree (reply_to_id) WHERE (reply_to_id IS NOT NULL);

CREATE INDEX chat_messages_sender_user_idx ON public.chat_messages USING btree (sender_user_id, created_at DESC);

CREATE INDEX chat_messages_sender_guest_idx ON public.chat_messages USING btree (sender_guest_id, created_at DESC);

CREATE INDEX chat_messages_deleted_by_idx ON public.chat_messages USING btree (deleted_by) WHERE (deleted_by IS NOT NULL);

CREATE INDEX idx_chat_messages_room_seq ON public.chat_messages USING btree (room_id, seq DESC) WHERE (deleted_at IS NULL);

CREATE INDEX idx_chat_messages_conv_seq ON public.chat_messages USING btree (conversation_id, seq DESC) WHERE (deleted_at IS NULL);

ALTER TABLE "public"."chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_emoji_check" CHECK (char_length(emoji) >= 1 AND char_length(emoji) <= 16);

ALTER TABLE "public"."chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_message_reactions_user_idx ON public.chat_message_reactions USING btree (user_id);

CREATE INDEX idx_chat_reactions_msg ON public.chat_message_reactions USING btree (message_id);

ALTER TABLE "public"."chat_read_pointers" ADD CONSTRAINT "chat_read_pointers_check" CHECK ((room_id IS NULL) <> (conversation_id IS NULL));

ALTER TABLE "public"."chat_read_pointers" ADD CONSTRAINT "chat_read_pointers_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_read_pointers" ADD CONSTRAINT "chat_read_pointers_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_read_pointers" ADD CONSTRAINT "chat_read_pointers_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX chat_read_pointers_room_uidx ON public.chat_read_pointers USING btree (user_id, room_id) WHERE (room_id IS NOT NULL);

CREATE UNIQUE INDEX chat_read_pointers_conv_uidx ON public.chat_read_pointers USING btree (user_id, conversation_id) WHERE (conversation_id IS NOT NULL);

CREATE INDEX chat_read_pointers_room_idx ON public.chat_read_pointers USING btree (room_id);

CREATE INDEX chat_read_pointers_conv_idx ON public.chat_read_pointers USING btree (conversation_id);

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_check" CHECK ((user_id IS NULL) <> (guest_session_id IS NULL));

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_guest_session_id_fkey" FOREIGN KEY (guest_session_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_presence_key_check" CHECK (presence_key ~ '^(u|g):[0-9a-f-]{36}$'::text);

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_status_check" CHECK (status = ANY (ARRAY['online'::text, 'away'::text, 'busy'::text]));

ALTER TABLE "public"."chat_user_presence" ADD CONSTRAINT "chat_user_presence_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_user_presence_room_seen ON public.chat_user_presence USING btree (room_id, last_seen_at DESC);

CREATE INDEX chat_user_presence_user_idx ON public.chat_user_presence USING btree (user_id);

CREATE INDEX chat_user_presence_guest_idx ON public.chat_user_presence USING btree (guest_session_id);

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_height_check" CHECK (height >= 1 AND height <= 20000);

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_message_id_fkey" FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_mime_type_check" CHECK (mime_type = ANY (ARRAY['image/png'::text, 'image/jpeg'::text, 'image/webp'::text, 'image/gif'::text]));

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_size_bytes_check" CHECK (size_bytes >= 1 AND size_bytes <= 5242880);

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_storage_path_check" CHECK (storage_path ~ '^u/[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp|gif)$'::text);

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_uploader_id_fkey" FOREIGN KEY (uploader_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_attachments" ADD CONSTRAINT "chat_attachments_width_check" CHECK (width >= 1 AND width <= 20000);

CREATE INDEX chat_attachments_message_idx ON public.chat_attachments USING btree (message_id);

CREATE INDEX chat_attachments_uploader_idx ON public.chat_attachments USING btree (uploader_id);

CREATE INDEX idx_chat_attachments_msg ON public.chat_attachments USING btree (message_id);

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_handled_by_fkey" FOREIGN KEY (handled_by) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_message_id_fkey" FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_reason_check" CHECK (char_length(reason) >= 3 AND char_length(reason) <= 500);

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_reported_guest_id_fkey" FOREIGN KEY (reported_guest_id) REFERENCES chat_guest_sessions(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_reported_user_id_fkey" FOREIGN KEY (reported_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_reports" ADD CONSTRAINT "chat_reports_reporter_user_id_fkey" FOREIGN KEY (reporter_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX chat_reports_once_per_message ON public.chat_reports USING btree (reporter_user_id, message_id) WHERE (message_id IS NOT NULL);

CREATE INDEX chat_reports_status_idx ON public.chat_reports USING btree (status, created_at DESC);

CREATE INDEX chat_reports_message_idx ON public.chat_reports USING btree (message_id);

CREATE INDEX chat_reports_reported_user_idx ON public.chat_reports USING btree (reported_user_id);

CREATE INDEX chat_reports_reported_guest_idx ON public.chat_reports USING btree (reported_guest_id);

CREATE INDEX chat_reports_handled_by_idx ON public.chat_reports USING btree (handled_by);

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_message_id_fkey" FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_reason_check" CHECK (char_length(reason) <= 500);

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_room_id_fkey" FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_target_guest_id_fkey" FOREIGN KEY (target_guest_id) REFERENCES chat_guest_sessions(id) ON DELETE SET NULL;

ALTER TABLE "public"."chat_moderation_actions" ADD CONSTRAINT "chat_moderation_actions_target_user_id_fkey" FOREIGN KEY (target_user_id) REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX chat_moderation_room_idx ON public.chat_moderation_actions USING btree (room_id, created_at DESC);

CREATE INDEX chat_moderation_target_user_idx ON public.chat_moderation_actions USING btree (target_user_id);

CREATE INDEX chat_moderation_target_guest_idx ON public.chat_moderation_actions USING btree (target_guest_id);

CREATE INDEX chat_moderation_message_idx ON public.chat_moderation_actions USING btree (message_id);

CREATE INDEX chat_moderation_actor_idx ON public.chat_moderation_actions USING btree (actor_user_id);

ALTER TABLE "public"."chat_guest_conversation_members" ADD CONSTRAINT "chat_guest_conversation_members_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_guest_conversation_members" ADD CONSTRAINT "chat_guest_conversation_members_guest_session_id_fkey" FOREIGN KEY (guest_session_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

CREATE INDEX chat_guest_conversation_members_guest_idx ON public.chat_guest_conversation_members USING btree (guest_session_id);

ALTER TABLE "public"."system_secret_store" ADD CONSTRAINT "system_secret_store_name_check" CHECK (name ~ '^[A-Z][A-Z0-9_]{2,63}$'::text);

ALTER TABLE "public"."system_secret_store" ADD CONSTRAINT "system_secret_store_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id);

CREATE INDEX system_secret_store_updated_by_idx ON public.system_secret_store USING btree (updated_by);

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocked_check" CHECK ((blocked_user_id IS NULL) <> (blocked_guest_id IS NULL));

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocked_guest_id_fkey" FOREIGN KEY (blocked_guest_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocked_user_id_fkey" FOREIGN KEY (blocked_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocker_check" CHECK ((blocker_user_id IS NULL) <> (blocker_guest_id IS NULL));

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocker_guest_id_fkey" FOREIGN KEY (blocker_guest_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_blocker_user_id_fkey" FOREIGN KEY (blocker_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_dm_blocks" ADD CONSTRAINT "chat_dm_blocks_guest_check" CHECK (blocker_guest_id IS NOT NULL OR blocked_guest_id IS NOT NULL);

CREATE UNIQUE INDEX chat_dm_blocks_pair_uidx ON public.chat_dm_blocks USING btree (COALESCE(blocker_user_id, blocker_guest_id), COALESCE(blocked_user_id, blocked_guest_id));

CREATE INDEX chat_dm_blocks_blocked_idx ON public.chat_dm_blocks USING btree (COALESCE(blocked_user_id, blocked_guest_id));

CREATE INDEX chat_dm_blocks_blocker_user_idx ON public.chat_dm_blocks USING btree (blocker_user_id) WHERE (blocker_user_id IS NOT NULL);

CREATE INDEX chat_dm_blocks_blocker_guest_idx ON public.chat_dm_blocks USING btree (blocker_guest_id) WHERE (blocker_guest_id IS NOT NULL);

CREATE INDEX chat_dm_blocks_blocked_user_idx ON public.chat_dm_blocks USING btree (blocked_user_id) WHERE (blocked_user_id IS NOT NULL);

CREATE INDEX chat_dm_blocks_blocked_guest_idx ON public.chat_dm_blocks USING btree (blocked_guest_id) WHERE (blocked_guest_id IS NOT NULL);

ALTER TABLE "public"."chat_guest_claims" ADD CONSTRAINT "chat_guest_claims_guest_session_id_fkey" FOREIGN KEY (guest_session_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."chat_guest_claims" ADD CONSTRAINT "chat_guest_claims_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE INDEX chat_guest_claims_user_idx ON public.chat_guest_claims USING btree (user_id);

ALTER TABLE "public"."system_configuration_audit" ADD CONSTRAINT "system_configuration_audit_administrator_id_fkey" FOREIGN KEY (administrator_id) REFERENCES profiles(id);

CREATE INDEX system_configuration_audit_admin_idx ON public.system_configuration_audit USING btree (administrator_id);

CREATE INDEX system_configuration_audit_created_idx ON public.system_configuration_audit USING btree (created_at DESC, id);

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_check" CHECK ((kind = 'vote'::text) = (competition_id IS NOT NULL));

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_competition_id_fkey" FOREIGN KEY (competition_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_entry_id_fkey" FOREIGN KEY (entry_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_kind_check" CHECK (kind = ANY (ARRAY['like'::text, 'bookmark'::text, 'member'::text, 'report'::text, 'comment'::text, 'vote'::text]));

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES social_interactions(id);

ALTER TABLE "public"."social_interactions" ADD CONSTRAINT "social_interactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

CREATE UNIQUE INDEX social_unique_toggle ON public.social_interactions USING btree (entry_id, user_id, kind) WHERE (kind = ANY (ARRAY['like'::text, 'bookmark'::text, 'member'::text, 'report'::text]));

CREATE UNIQUE INDEX social_unique_competition_vote ON public.social_interactions USING btree (competition_id, user_id) WHERE (kind = 'vote'::text);

CREATE INDEX social_interactions_entry ON public.social_interactions USING btree (entry_id, kind, created_at, id);

ALTER TABLE "public"."system_integrations" ADD CONSTRAINT "system_integrations_connection_status_check" CHECK (connection_status = ANY (ARRAY['connected'::text, 'pending'::text, 'disabled'::text, 'warning'::text, 'error'::text, 'configuration_required'::text]));

ALTER TABLE "public"."system_integrations" ADD CONSTRAINT "system_integrations_identifier_check" CHECK (identifier = ANY (ARRAY['supabase'::text, 'websocket'::text, 'multiplayer'::text]));

ALTER TABLE "public"."system_integrations" ADD CONSTRAINT "system_integrations_public_configuration_check" CHECK (jsonb_typeof(public_configuration) = 'object'::text);

ALTER TABLE "public"."system_runtime_settings" ADD CONSTRAINT "system_runtime_settings_key_check" CHECK (key = ANY (ARRAY['application'::text, 'installer'::text]));

ALTER TABLE "public"."system_runtime_settings" ADD CONSTRAINT "system_runtime_settings_value_check" CHECK (jsonb_typeof(value) = 'object'::text);

ALTER TABLE "public"."social_entries" ADD CONSTRAINT "social_entries_author_id_fkey" FOREIGN KEY (author_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_entries" ADD CONSTRAINT "social_entries_background_id_valid" CHECK (background_id IS NULL OR (background_id = ANY (ARRAY['love-rose-bokeh'::text, 'love-purple-sunset'::text, 'love-rose-petals'::text, 'love-moonlit-romance'::text, 'life-moonlit-lake'::text, 'life-quiet-road'::text, 'life-twilight-landscape'::text, 'friends-sunset'::text, 'friends-silhouettes'::text, 'friends-bonfire'::text, 'motivation-golden-sunrise'::text, 'motivation-mountain-peak'::text, 'motivation-road-to-light'::text, 'sadness-rainy-window'::text, 'sadness-lonely-silhouette'::text, 'sadness-rain-street'::text, 'nature-misty-mountains'::text, 'nature-forest-light'::text, 'nature-ocean-sky'::text, 'social-city-lights'::text, 'social-community-silhouettes'::text, 'spiritual-lotus-gold'::text, 'spiritual-temple-calm'::text, 'spiritual-celestial-purple'::text, 'general-abstract-gradient'::text])));

ALTER TABLE "public"."social_entries" ADD CONSTRAINT "social_entries_community_id_fkey" FOREIGN KEY (community_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_entries" ADD CONSTRAINT "social_entries_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES social_entries(id) ON DELETE CASCADE;

ALTER TABLE "public"."social_entries" ADD CONSTRAINT "social_entries_winner_id_fkey" FOREIGN KEY (winner_id) REFERENCES profiles(id);

CREATE INDEX social_entries_feed ON public.social_entries USING btree (kind, status, created_at DESC, id);

CREATE INDEX social_entries_parent ON public.social_entries USING btree (parent_id, created_at, id);

CREATE INDEX social_entries_community ON public.social_entries USING btree (community_id, created_at, id);

ALTER TABLE "public"."dashboard_visibility" ADD CONSTRAINT "dashboard_visibility_guest_session_id_fkey" FOREIGN KEY (guest_session_id) REFERENCES chat_guest_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."dashboard_visibility" ADD CONSTRAINT "dashboard_visibility_one_owner" CHECK (num_nonnulls(user_id, guest_session_id) = 1);

ALTER TABLE "public"."dashboard_visibility" ADD CONSTRAINT "dashboard_visibility_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX dashboard_visibility_guest_key ON public.dashboard_visibility USING btree (guest_session_id) WHERE (guest_session_id IS NOT NULL);

CREATE UNIQUE INDEX dashboard_visibility_user_key ON public.dashboard_visibility USING btree (user_id) WHERE (user_id IS NOT NULL);

ALTER TABLE "public"."social_entry_owners" ADD CONSTRAINT "social_entry_owners_entry_id_fkey" FOREIGN KEY (entry_id) REFERENCES social_entries(id) ON DELETE CASCADE;

ALTER TABLE "public"."social_entry_owners" ADD CONSTRAINT "social_entry_owners_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_community_roles" ADD CONSTRAINT "social_community_roles_community_id_fkey" FOREIGN KEY (community_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_community_roles" ADD CONSTRAINT "social_community_roles_role_check" CHECK (role = 'moderator'::text);

ALTER TABLE "public"."social_community_roles" ADD CONSTRAINT "social_community_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_friendships" ADD CONSTRAINT "social_friendships_check" CHECK (requester_id <> recipient_id);

ALTER TABLE "public"."social_friendships" ADD CONSTRAINT "social_friendships_recipient_id_fkey" FOREIGN KEY (recipient_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_friendships" ADD CONSTRAINT "social_friendships_requester_id_fkey" FOREIGN KEY (requester_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_friendships" ADD CONSTRAINT "social_friendships_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text]));

CREATE UNIQUE INDEX social_unique_friend_pair ON public.social_friendships USING btree (LEAST(requester_id, recipient_id), GREATEST(requester_id, recipient_id));

ALTER TABLE "public"."social_notifications" ADD CONSTRAINT "social_notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

CREATE INDEX social_notifications_owner ON public.social_notifications USING btree (user_id, created_at DESC, id);

CREATE INDEX chat_messaging_permission_audit_target ON public.chat_messaging_permission_audit USING btree (target_type, target_id, created_at DESC, id);

ALTER TABLE "public"."social_preferences" ADD CONSTRAINT "social_preferences_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_ledger" ADD CONSTRAINT "social_ledger_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_ledger" ADD CONSTRAINT "social_ledger_currency_check" CHECK (currency = 'xp'::text);

ALTER TABLE "public"."social_ledger" ADD CONSTRAINT "social_ledger_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

CREATE INDEX social_ledger_owner ON public.social_ledger USING btree (user_id, currency, created_at);

ALTER TABLE "public"."chat_messaging_permissions" ADD CONSTRAINT "chat_messaging_permissions_target_type_check" CHECK (target_type = ANY (ARRAY['user'::text, 'guest'::text]));

ALTER TABLE "public"."social_requests" ADD CONSTRAINT "social_requests_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_audit" ADD CONSTRAINT "social_audit_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_rate_windows" ADD CONSTRAINT "social_rate_windows_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_competition_id_fkey" FOREIGN KEY (competition_id) REFERENCES social_entries(id) ON DELETE CASCADE;

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_entry_type_check" CHECK (entry_type = ANY (ARRAY['text'::text, 'poetry'::text]));

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_entry_xp_check" CHECK (entry_xp >= 0 AND entry_xp <= 10000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_first_xp_check" CHECK (first_xp >= 0 AND first_xp <= 100000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_likes_mission_xp_check" CHECK (likes_mission_xp >= 0 AND likes_mission_xp <= 10000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_max_participants_check" CHECK (max_participants >= 1 AND max_participants <= 100000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_result_mode_check" CHECK (result_mode = ANY (ARRAY['votes'::text, 'manual'::text]));

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_reward_order" CHECK (first_xp >= second_xp AND second_xp >= third_xp);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_rules_check" CHECK (length(rules) <= 2000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_second_xp_check" CHECK (second_xp >= 0 AND second_xp <= 100000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_third_xp_check" CHECK (third_xp >= 0 AND third_xp <= 100000);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id);

ALTER TABLE "public"."social_competition_settings" ADD CONSTRAINT "social_competition_settings_winner_count_check" CHECK (winner_count >= 1 AND winner_count <= 3);

ALTER TABLE "public"."social_configuration" ADD CONSTRAINT "social_configuration_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_awarded_xp_check" CHECK (awarded_xp >= 0);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_competition_id_fkey" FOREIGN KEY (competition_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_finalized_by_fkey" FOREIGN KEY (finalized_by) REFERENCES profiles(id);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_method_check" CHECK (method = ANY (ARRAY['votes'::text, 'manual'::text]));

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_place_check" CHECK (place >= 1 AND place <= 3);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_submission_id_fkey" FOREIGN KEY (submission_id) REFERENCES social_entries(id);

ALTER TABLE "public"."social_competition_results" ADD CONSTRAINT "social_competition_results_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id);

CREATE INDEX social_competition_results_user ON public.social_competition_results USING btree (user_id);

CREATE TRIGGER profiles_touch BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

CREATE TRIGGER chat_user_settings_touch BEFORE UPDATE ON chat_user_settings FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER chat_rooms_touch BEFORE UPDATE ON chat_rooms FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER chat_messages_rate_limit BEFORE INSERT ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_enforce_rate_limit();

CREATE TRIGGER chat_messages_before_update BEFORE UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_message_before_update();

CREATE TRIGGER chat_messages_ring AFTER INSERT OR UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_ring_message();

CREATE TRIGGER chat_reactions_ring AFTER INSERT OR DELETE ON chat_message_reactions FOR EACH ROW EXECUTE FUNCTION chat_ring_reaction();

CREATE TRIGGER social_friendship_updated BEFORE UPDATE ON social_friendships FOR EACH ROW EXECUTE FUNCTION social_touch_updated();

CREATE TRIGGER social_preferences_updated BEFORE UPDATE ON social_preferences FOR EACH ROW EXECUTE FUNCTION social_touch_updated();

CREATE TRIGGER social_configuration_updated BEFORE UPDATE ON social_configuration FOR EACH ROW EXECUTE FUNCTION social_touch_updated();

CREATE TRIGGER social_community_role_updated BEFORE UPDATE ON social_community_roles FOR EACH ROW EXECUTE FUNCTION social_touch_updated();

CREATE TRIGGER social_entry_validation BEFORE INSERT OR UPDATE ON social_entries FOR EACH ROW EXECUTE FUNCTION social_validate_entry();

CREATE TRIGGER social_ledger_validation BEFORE INSERT ON social_ledger FOR EACH ROW EXECUTE FUNCTION social_validate_ledger();

CREATE TRIGGER social_interaction_validation BEFORE INSERT OR UPDATE ON social_interactions FOR EACH ROW EXECUTE FUNCTION social_validate_interaction();

CREATE TRIGGER social_competition_maintenance_row BEFORE INSERT OR DELETE OR UPDATE ON social_competition_settings FOR EACH ROW EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_maintenance_truncate BEFORE TRUNCATE ON social_competition_settings FOR EACH STATEMENT EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_maintenance_row BEFORE INSERT OR DELETE OR UPDATE ON social_competition_results FOR EACH ROW EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_maintenance_truncate BEFORE TRUNCATE ON social_competition_results FOR EACH STATEMENT EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_maintenance_row BEFORE INSERT OR DELETE OR UPDATE ON social_user_badges FOR EACH ROW EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_maintenance_truncate BEFORE TRUNCATE ON social_user_badges FOR EACH STATEMENT EXECUTE FUNCTION social_competition_maintenance_guard();

CREATE TRIGGER social_competition_settings_lock BEFORE INSERT OR DELETE OR UPDATE ON social_competition_settings FOR EACH ROW EXECUTE FUNCTION social_competition_settings_guard();

CREATE TRIGGER social_competition_submission_check BEFORE INSERT ON social_entries FOR EACH ROW WHEN (new.parent_id IS NOT NULL) EXECUTE FUNCTION social_competition_submission_guard();

CREATE TRIGGER social_competition_submission_change BEFORE UPDATE OF body, image_path, kind, parent_id, author_id ON social_entries FOR EACH ROW WHEN (old.parent_id IS NOT NULL OR new.parent_id IS NOT NULL) EXECUTE FUNCTION social_competition_submission_guard();

CREATE TRIGGER social_competition_owner_check BEFORE INSERT OR DELETE OR UPDATE ON social_entry_owners FOR EACH ROW EXECUTE FUNCTION social_competition_owner_guard();

CREATE TRIGGER social_competition_owner_truncate BEFORE TRUNCATE ON social_entry_owners FOR EACH STATEMENT EXECUTE FUNCTION social_competition_owner_guard();

CREATE TRIGGER social_competition_submission_delete BEFORE DELETE ON social_entries FOR EACH ROW WHEN (old.parent_id IS NOT NULL) EXECUTE FUNCTION social_competition_submission_delete_guard();

CREATE TRIGGER social_competition_integrity BEFORE UPDATE OF winner_id, starts_at, ends_at, community_id ON social_entries FOR EACH ROW WHEN (old.kind = 'competition'::text) EXECUTE FUNCTION social_competition_guard();

CREATE TRIGGER social_competition_entry_reward AFTER INSERT ON social_entry_owners FOR EACH ROW EXECUTE FUNCTION social_competition_on_entry();

CREATE TRIGGER social_competition_like_mission AFTER INSERT ON social_interactions FOR EACH ROW EXECUTE FUNCTION social_competition_on_like();

CREATE TRIGGER social_competition_result_record AFTER UPDATE OF winner_id ON social_entries FOR EACH ROW WHEN (old.kind = 'competition'::text AND old.winner_id IS NULL AND new.winner_id IS NOT NULL) EXECUTE FUNCTION social_competition_on_result();

CREATE TRIGGER yaarzo_game_room_touch BEFORE UPDATE ON yaarzo_game_rooms FOR EACH ROW EXECUTE FUNCTION yaarzo_game_touch();

CREATE TRIGGER yaarzo_game_transport_touch BEFORE UPDATE ON yaarzo_game_transports FOR EACH ROW EXECUTE FUNCTION yaarzo_game_touch();

CREATE TRIGGER dashboard_visibility_touch BEFORE UPDATE ON dashboard_visibility FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER chat_messaging_permission_touch BEFORE UPDATE ON chat_messaging_permissions FOR EACH ROW EXECUTE FUNCTION chat_messaging_permission_touch();

CREATE TRIGGER chat_messages_messaging_permission BEFORE INSERT OR UPDATE ON chat_messages FOR EACH ROW EXECUTE FUNCTION chat_enforce_messaging_permission();

CREATE TRIGGER system_integrations_touch BEFORE UPDATE ON system_integrations FOR EACH ROW EXECUTE FUNCTION system_config_touch();

CREATE TRIGGER system_runtime_settings_touch BEFORE UPDATE ON system_runtime_settings FOR EACH ROW EXECUTE FUNCTION system_config_touch();

CREATE TRIGGER system_secret_store_touch BEFORE UPDATE ON system_secret_store FOR EACH ROW EXECUTE FUNCTION system_config_touch();

CREATE POLICY "yaarzo_room_audit_read" ON "public"."yaarzo_room_audit" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((current_user_has_role('admin'::app_role) IS TRUE));

CREATE POLICY "social_user_badges_read" ON "public"."social_user_badges" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = auth.uid()));

CREATE POLICY "yaarzo_chat_attachment_read" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((bucket_id = 'chat-attachments'::text) AND (EXISTS ( SELECT 1
   FROM (chat_attachments a
     JOIN chat_messages m ON ((m.id = a.message_id)))
  WHERE ((a.storage_path = objects.name) AND (m.deleted_at IS NULL))))));

CREATE POLICY "yaarzo_chat_attachment_upload" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((bucket_id = 'chat-attachments'::text) AND (name ~ (('^u/'::text || (auth.uid())::text) || '/[0-9a-f-]{36}\.(png|jpg|webp|gif)$'::text))));

CREATE POLICY "Profiles visible to people you share a room or DM with" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((id = ( SELECT auth.uid() AS uid)) OR ( SELECT chat_is_staff() AS chat_is_staff) OR (EXISTS ( SELECT 1
   FROM chat_room_members rm
  WHERE ((rm.user_id = profiles.id) AND chat_can_read_room(rm.room_id)))) OR (EXISTS ( SELECT 1
   FROM chat_conversation_members cm
  WHERE ((cm.user_id = profiles.id) AND chat_is_conversation_member(cm.conversation_id))))));

CREATE POLICY "Users update their own profile" ON "public"."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users read their own roles" ON "public"."user_roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "yaarzo_game_rooms_server_only" ON "public"."yaarzo_game_rooms" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "yaarzo_game_commands_server_only" ON "public"."yaarzo_game_commands" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "yaarzo_game_own_history" ON "public"."yaarzo_game_results" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users read their own chat settings" ON "public"."chat_user_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "yaarzo_game_transports_server_only" ON "public"."yaarzo_game_transports" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "Signed-in users see public rooms and rooms they belong to" ON "public"."chat_rooms" AS PERMISSIVE FOR SELECT TO "authenticated" USING (chat_can_read_room(id));

CREATE POLICY "Public rooms are listed to everyone" ON "public"."chat_rooms" AS PERMISSIVE FOR SELECT TO "anon" USING (((visibility = 'public'::chat_room_visibility) AND (archived_at IS NULL)));

CREATE POLICY "Members of readable rooms are visible" ON "public"."chat_room_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING (chat_can_read_room(room_id));

CREATE POLICY "Own restrictions; room moderators and staff see theirs" ON "public"."chat_restrictions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT chat_is_staff() AS chat_is_staff) OR ((room_id IS NOT NULL) AND chat_can_moderate_room(room_id))));

CREATE POLICY "config_admin_self" ON "public"."system_config_admins" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Participants see their conversations" ON "public"."chat_conversations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (chat_is_conversation_member(id));

CREATE POLICY "Participants see conversation members" ON "public"."chat_conversation_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING (chat_is_conversation_member(conversation_id));

CREATE POLICY "Users see only blocks they made" ON "public"."chat_user_blocks" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((blocker_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Readers of a room or conversation see its messages" ON "public"."chat_messages" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((((room_id IS NOT NULL) AND chat_can_read_room(room_id)) OR ((conversation_id IS NOT NULL) AND chat_is_conversation_member(conversation_id))) AND ((sender_user_id IS NULL) OR (NOT (EXISTS ( SELECT 1
   FROM chat_user_blocks b
  WHERE ((b.blocker_id = ( SELECT auth.uid() AS uid)) AND (b.blocked_id = chat_messages.sender_user_id))))))));

CREATE POLICY "Reactions follow message visibility" ON "public"."chat_message_reactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM chat_messages m
  WHERE (m.id = chat_message_reactions.message_id))));

CREATE POLICY "Own pointers; DM partners see read receipts" ON "public"."chat_read_pointers" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR ((conversation_id IS NOT NULL) AND chat_is_conversation_member(conversation_id))));

CREATE POLICY "Presence visible only for readable rooms" ON "public"."chat_user_presence" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((room_id IS NOT NULL) AND chat_can_read_room(room_id)));

CREATE POLICY "Attachments follow message visibility" ON "public"."chat_attachments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM chat_messages m
  WHERE (m.id = chat_attachments.message_id))));

CREATE POLICY "Reporters and staff see reports" ON "public"."chat_reports" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((reporter_user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT chat_is_staff() AS chat_is_staff)));

CREATE POLICY "Staff and that room's moderators see the moderation log" ON "public"."chat_moderation_actions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT chat_is_staff() AS chat_is_staff) OR ((room_id IS NOT NULL) AND chat_can_moderate_room(room_id))));

CREATE POLICY "No direct access" ON "public"."chat_guest_conversation_members" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "system_secrets_server_only" ON "public"."system_secret_store" AS PERMISSIVE FOR ALL TO "service_role" USING (true) WITH CHECK (true);

CREATE POLICY "No direct access" ON "public"."chat_dm_blocks" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "No direct access" ON "public"."chat_guest_claims" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "config_admin_read" ON "public"."system_configuration_audit" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT system_is_config_admin() AS system_is_config_admin));

CREATE POLICY "social_interaction_read" ON "public"."social_interactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((social_can_read_entry(entry_id) AND ((kind = ANY (ARRAY['like'::text, 'comment'::text, 'vote'::text])) OR ((kind = 'member'::text) AND social_is_community_member(entry_id)) OR (user_id = auth.uid()) OR ((kind = 'report'::text) AND current_user_has_role('admin'::app_role)))));

CREATE POLICY "config_admin_read" ON "public"."system_integrations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT system_is_config_admin() AS system_is_config_admin));

CREATE POLICY "config_admin_read" ON "public"."system_runtime_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (( SELECT system_is_config_admin() AS system_is_config_admin));

CREATE POLICY "social_entry_read" ON "public"."social_entries" AS PERMISSIVE FOR SELECT TO "authenticated" USING (social_can_read_entry(id));

CREATE POLICY "No direct access" ON "public"."dashboard_visibility" AS PERMISSIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);

CREATE POLICY "social_owner_private" ON "public"."social_entry_owners" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = auth.uid()));

CREATE POLICY "social_community_roles_read" ON "public"."social_community_roles" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((social_can_read_entry(community_id) AND social_is_community_member(community_id)));

CREATE POLICY "social_friend_read" ON "public"."social_friendships" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((auth.uid() = requester_id) OR (auth.uid() = recipient_id)));

CREATE POLICY "social_notification_read" ON "public"."social_notifications" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = auth.uid()));

CREATE POLICY "social_preferences_read" ON "public"."social_preferences" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = auth.uid()));

CREATE POLICY "social_ledger_read" ON "public"."social_ledger" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = auth.uid()) OR current_user_has_role('admin'::app_role)));

CREATE POLICY "social_request_private" ON "public"."social_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((actor_id = auth.uid()));

CREATE POLICY "social_audit_admin" ON "public"."social_audit" AS PERMISSIVE FOR SELECT TO "authenticated" USING (current_user_has_role('admin'::app_role));

CREATE POLICY "social_rate_private" ON "public"."social_rate_windows" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((actor_id = auth.uid()));

CREATE POLICY "social_competition_settings_read" ON "public"."social_competition_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (social_can_read_entry(competition_id));

CREATE POLICY "social_configuration_read" ON "public"."social_configuration" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((current_user_has_role('admin'::app_role) IS TRUE));

CREATE POLICY "social_competition_results_read" ON "public"."social_competition_results" AS PERMISSIVE FOR SELECT TO "authenticated" USING (social_can_read_entry(competition_id));

INSERT INTO public.system_runtime_settings(key,value) VALUES ('installer','{"step":1,"locked":false,"mode":"new","wizardVersion":2}'::jsonb);

INSERT INTO public.chat_settings(id) VALUES (true);

INSERT INTO public.social_competition_maintenance(id) VALUES (true);
