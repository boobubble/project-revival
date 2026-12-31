export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      chat_attachments: {
        Row: {
          created_at: string
          height: number | null
          id: string
          message_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          uploader_id: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          message_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          uploader_id?: string | null
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          message_id?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          uploader_id?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_attachments_uploader_id_fkey"
            columns: ["uploader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversation_members: {
        Row: {
          conversation_id: string
          hidden_at: string | null
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          hidden_at?: string | null
          joined_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          hidden_at?: string | null
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string | null
          pair_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          pair_key: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          pair_key?: string
        }
        Relationships: []
      }
      chat_device_presence: {
        Row: {
          created_at: string
          device_id: string
          expires_at: string
          room_id: string | null
          transport: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          expires_at: string
          room_id?: string | null
          transport: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          expires_at?: string
          room_id?: string | null
          transport?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_device_presence_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_device_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_device_receipts: {
        Row: {
          created_at: string
          device_id: string
          message_id: string
          received_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          message_id: string
          received_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          message_id?: string
          received_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_device_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_device_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_device_settings: {
        Row: {
          created_at: string
          enabled: boolean
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      chat_dm_blocks: {
        Row: {
          blocked_guest_id: string | null
          blocked_user_id: string | null
          blocker_guest_id: string | null
          blocker_user_id: string | null
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_guest_id?: string | null
          blocked_user_id?: string | null
          blocker_guest_id?: string | null
          blocker_user_id?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          blocked_guest_id?: string | null
          blocked_user_id?: string | null
          blocker_guest_id?: string | null
          blocker_user_id?: string | null
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_dm_blocks_blocked_guest_id_fkey"
            columns: ["blocked_guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_dm_blocks_blocked_user_id_fkey"
            columns: ["blocked_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_dm_blocks_blocker_guest_id_fkey"
            columns: ["blocker_guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_dm_blocks_blocker_user_id_fkey"
            columns: ["blocker_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_guest_claims: {
        Row: {
          claimed_at: string
          conversations_moved: number
          guest_session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          conversations_moved?: number
          guest_session_id: string
          user_id: string
        }
        Update: {
          claimed_at?: string
          conversations_moved?: number
          guest_session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_guest_claims_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: true
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_guest_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_guest_conversation_members: {
        Row: {
          conversation_id: string
          guest_session_id: string
          hidden_at: string | null
          joined_at: string
          last_read_seq: number
          read_at: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          guest_session_id: string
          hidden_at?: string | null
          joined_at?: string
          last_read_seq?: number
          read_at?: string | null
        }
        Update: {
          conversation_id?: string
          guest_session_id?: string
          hidden_at?: string | null
          joined_at?: string
          last_read_seq?: number
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_guest_conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_guest_conversation_members_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_guest_gateway_leases: {
        Row: {
          device_id: string
          expires_at: string
          guest_id: string
          room_id: string | null
        }
        ComputedFields: never
        Insert: {
          device_id: string
          expires_at: string
          guest_id: string
          room_id?: string | null
        }
        Update: {
          device_id?: string
          expires_at?: string
          guest_id?: string
          room_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_guest_gateway_leases_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_guest_gateway_leases_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_guest_gateway_nonces: {
        Row: {
          expires_at: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          nonce: string
        }
        Update: {
          expires_at?: string
          nonce?: string
        }
        Relationships: []
      }
      chat_guest_gateway_receipts: {
        Row: {
          device_id: string
          guest_id: string
          message_id: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          device_id: string
          guest_id: string
          message_id: string
          received_at?: string
        }
        Update: {
          device_id?: string
          guest_id?: string
          message_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_guest_gateway_receipts_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_guest_gateway_receipts_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_guest_sessions: {
        Row: {
          created_at: string
          expires_at: string
          gender: string | null
          id: string
          ip_hash: string | null
          last_seen_at: string
          nickname: string
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          gender?: string | null
          id?: string
          ip_hash?: string | null
          last_seen_at?: string
          nickname: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          gender?: string | null
          id?: string
          ip_hash?: string | null
          last_seen_at?: string
          nickname?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: []
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string | null
          client_message_id: string
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          id: string
          kind: string
          reply_to_id: string | null
          room_id: string | null
          sender_avatar_url: string | null
          sender_guest_id: string | null
          sender_name: string
          sender_user_id: string | null
          seq: number
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          client_message_id: string
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          id?: string
          kind?: string
          reply_to_id?: string | null
          room_id?: string | null
          sender_avatar_url?: string | null
          sender_guest_id?: string | null
          sender_name: string
          sender_user_id?: string | null
          seq?: never
        }
        Update: {
          body?: string | null
          client_message_id?: string
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          id?: string
          kind?: string
          reply_to_id?: string | null
          room_id?: string | null
          sender_avatar_url?: string | null
          sender_guest_id?: string | null
          sender_name?: string
          sender_user_id?: string | null
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_guest_id_fkey"
            columns: ["sender_guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messaging_permission_audit: {
        Row: {
          admin_id: string
          created_at: string
          id: string
          new_allowed: boolean
          old_allowed: boolean
          permission: string
          reason: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: string
          new_allowed: boolean
          old_allowed: boolean
          permission: string
          reason?: string
          target_id: string
          target_type: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: string
          new_allowed?: boolean
          old_allowed?: boolean
          permission?: string
          reason?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      chat_messaging_permissions: {
        Row: {
          created_at: string
          dm_allowed: boolean
          lobby_allowed: boolean
          reason: string
          target_id: string
          target_type: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dm_allowed?: boolean
          lobby_allowed?: boolean
          reason?: string
          target_id: string
          target_type: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          dm_allowed?: boolean
          lobby_allowed?: boolean
          reason?: string
          target_id?: string
          target_type?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      chat_moderation_actions: {
        Row: {
          action: Database["public"]["Enums"]["chat_mod_action"]
          actor_user_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          message_id: string | null
          reason: string | null
          room_id: string | null
          target_guest_id: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["chat_mod_action"]
          actor_user_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          message_id?: string | null
          reason?: string | null
          room_id?: string | null
          target_guest_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: Database["public"]["Enums"]["chat_mod_action"]
          actor_user_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          message_id?: string | null
          reason?: string | null
          room_id?: string | null
          target_guest_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_moderation_actions_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_moderation_actions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_moderation_actions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_moderation_actions_target_guest_id_fkey"
            columns: ["target_guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rate_buckets: {
        Row: {
          bucket_key: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          hits: number
          window_start: string
        }
        Update: {
          bucket_key?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      chat_rate_limit_settings: {
        Row: {
          action: string
          max_count: number
          updated_at: string
          updated_by: string | null
          window_seconds: number
        }
        ComputedFields: never
        Insert: {
          action: string
          max_count: number
          updated_at?: string
          updated_by?: string | null
          window_seconds: number
        }
        Update: {
          action?: string
          max_count?: number
          updated_at?: string
          updated_by?: string | null
          window_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "chat_rate_limit_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_read_pointers: {
        Row: {
          conversation_id: string | null
          id: string
          last_read_seq: number
          read_at: string
          room_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          id?: string
          last_read_seq?: number
          read_at?: string
          room_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string | null
          id?: string
          last_read_seq?: number
          read_at?: string
          room_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_read_pointers_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_read_pointers_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_read_pointers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          created_at: string
          handled_by: string | null
          id: string
          message_id: string | null
          reason: string
          reported_guest_id: string | null
          reported_user_id: string | null
          reporter_user_id: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["chat_report_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_by?: string | null
          id?: string
          message_id?: string | null
          reason: string
          reported_guest_id?: string | null
          reported_user_id?: string | null
          reporter_user_id: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["chat_report_status"]
        }
        Update: {
          created_at?: string
          handled_by?: string | null
          id?: string
          message_id?: string | null
          reason?: string
          reported_guest_id?: string | null
          reported_user_id?: string | null
          reporter_user_id?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["chat_report_status"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reported_guest_id_fkey"
            columns: ["reported_guest_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_reporter_user_id_fkey"
            columns: ["reporter_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_restrictions: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          guest_session_id: string | null
          id: string
          kind: Database["public"]["Enums"]["chat_restriction"]
          reason: string | null
          revoked_at: string | null
          room_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          guest_session_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["chat_restriction"]
          reason?: string | null
          revoked_at?: string | null
          room_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          guest_session_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["chat_restriction"]
          reason?: string | null
          revoked_at?: string | null
          room_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_restrictions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_restrictions_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_restrictions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_restrictions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_members: {
        Row: {
          joined_at: string
          role: Database["public"]["Enums"]["chat_room_role"]
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          role?: Database["public"]["Enums"]["chat_room_role"]
          room_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          role?: Database["public"]["Enums"]["chat_room_role"]
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_room_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_secrets: {
        Row: {
          password_hash: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          password_hash: string
          room_id: string
        }
        Update: {
          password_hash?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_secrets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          allow_guests: boolean
          archived_at: string | null
          created_at: string
          description: string | null
          id: string
          is_lobby: boolean
          name: string
          owner_id: string | null
          slug: string
          sort_order: number
          topic: string | null
          updated_at: string
          visibility: Database["public"]["Enums"]["chat_room_visibility"]
        }
        ComputedFields: never
        Insert: {
          allow_guests?: boolean
          archived_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_lobby?: boolean
          name: string
          owner_id?: string | null
          slug: string
          sort_order?: number
          topic?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["chat_room_visibility"]
        }
        Update: {
          allow_guests?: boolean
          archived_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_lobby?: boolean
          name?: string
          owner_id?: string | null
          slug?: string
          sort_order?: number
          topic?: string | null
          updated_at?: string
          visibility?: Database["public"]["Enums"]["chat_room_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_rooms_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_settings: {
        Row: {
          dm_allow_nobody_option: boolean
          dm_default_privacy: Database["public"]["Enums"]["chat_dm_privacy"]
          guest_access_enabled: boolean
          guest_session_hours: number
          id: boolean
          kick_minutes: number
          message_edit_mode: Database["public"]["Enums"]["chat_edit_mode"]
          message_edit_window_minutes: number
          new_public_rooms_allow_guests: boolean
          private_room_creation: Database["public"]["Enums"]["chat_private_room_creation"]
          private_room_join: Database["public"]["Enums"]["chat_private_room_join"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          dm_allow_nobody_option?: boolean
          dm_default_privacy?: Database["public"]["Enums"]["chat_dm_privacy"]
          guest_access_enabled?: boolean
          guest_session_hours?: number
          id?: boolean
          kick_minutes?: number
          message_edit_mode?: Database["public"]["Enums"]["chat_edit_mode"]
          message_edit_window_minutes?: number
          new_public_rooms_allow_guests?: boolean
          private_room_creation?: Database["public"]["Enums"]["chat_private_room_creation"]
          private_room_join?: Database["public"]["Enums"]["chat_private_room_join"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          dm_allow_nobody_option?: boolean
          dm_default_privacy?: Database["public"]["Enums"]["chat_dm_privacy"]
          guest_access_enabled?: boolean
          guest_session_hours?: number
          id?: boolean
          kick_minutes?: number
          message_edit_mode?: Database["public"]["Enums"]["chat_edit_mode"]
          message_edit_window_minutes?: number
          new_public_rooms_allow_guests?: boolean
          private_room_creation?: Database["public"]["Enums"]["chat_private_room_creation"]
          private_room_join?: Database["public"]["Enums"]["chat_private_room_join"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_settings_audit: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          setting: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          setting: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          setting?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_settings_audit_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_user_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_user_blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_user_presence: {
        Row: {
          avatar_url: string | null
          display_name: string
          gender: string | null
          guest_session_id: string | null
          last_seen_at: string
          presence_key: string
          room_id: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          display_name: string
          gender?: string | null
          guest_session_id?: string | null
          last_seen_at?: string
          presence_key: string
          room_id?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          display_name?: string
          gender?: string | null
          guest_session_id?: string | null
          last_seen_at?: string
          presence_key?: string
          room_id?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_user_presence_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_user_presence_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_user_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_user_settings: {
        Row: {
          dm_privacy: Database["public"]["Enums"]["chat_dm_privacy"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dm_privacy?: Database["public"]["Enums"]["chat_dm_privacy"]
          updated_at?: string
          user_id: string
        }
        Update: {
          dm_privacy?: Database["public"]["Enums"]["chat_dm_privacy"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_user_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_visibility: {
        Row: {
          community_visible: boolean
          competition_visible: boolean
          created_at: string
          group_visible: boolean
          guest_session_id: string | null
          highlights_visible: boolean
          id: string
          radio_visible: boolean
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          community_visible?: boolean
          competition_visible?: boolean
          created_at?: string
          group_visible?: boolean
          guest_session_id?: string | null
          highlights_visible?: boolean
          id?: string
          radio_visible?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          community_visible?: boolean
          competition_visible?: boolean
          created_at?: string
          group_visible?: boolean
          guest_session_id?: string | null
          highlights_visible?: boolean
          id?: string
          radio_visible?: boolean
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_visibility_guest_session_id_fkey"
            columns: ["guest_session_id"]
            isOneToOne: false
            referencedRelation: "chat_guest_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_visibility_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          cover_url: string | null
          created_at: string
          display_name: string
          gender: string | null
          id: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          cover_url?: string | null
          created_at?: string
          display_name: string
          gender?: string | null
          id: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          cover_url?: string | null
          created_at?: string
          display_name?: string
          gender?: string | null
          id?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      seo_categories: {
        Row: {
          created_at: string
          description: string
          enabled: boolean
          id: string
          name: string
          parent_id: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          name: string
          parent_id?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          name?: string
          parent_id?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "seo_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_content_approvals: {
        Row: {
          approver_id: string
          content_id: string
          created_at: string
          decision: string
          id: string
          notes: string
          revision_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          approver_id: string
          content_id: string
          created_at?: string
          decision: string
          id?: string
          notes?: string
          revision_id: string
          seq?: never
        }
        Update: {
          approver_id?: string
          content_id?: string
          created_at?: string
          decision?: string
          id?: string
          notes?: string
          revision_id?: string
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "seo_content_approvals_revision_fk"
            columns: ["content_id", "revision_id"]
            isOneToOne: false
            referencedRelation: "seo_content_revisions"
            referencedColumns: ["content_id", "id"]
          },
        ]
      }
      seo_content_media: {
        Row: {
          alt_override: string
          content_id: string
          created_at: string
          decorative: boolean
          id: string
          media_id: string
          position: number
          role: string
        }
        ComputedFields: never
        Insert: {
          alt_override?: string
          content_id: string
          created_at?: string
          decorative?: boolean
          id?: string
          media_id: string
          position?: number
          role: string
        }
        Update: {
          alt_override?: string
          content_id?: string
          created_at?: string
          decorative?: boolean
          id?: string
          media_id?: string
          position?: number
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_content_media_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_content_media_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "seo_media"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_content_relations: {
        Row: {
          anchor_text: string
          created_at: string
          id: string
          position: number
          relation_type: string
          source_content_id: string
          target_content_id: string
        }
        ComputedFields: never
        Insert: {
          anchor_text?: string
          created_at?: string
          id?: string
          position?: number
          relation_type: string
          source_content_id: string
          target_content_id: string
        }
        Update: {
          anchor_text?: string
          created_at?: string
          id?: string
          position?: number
          relation_type?: string
          source_content_id?: string
          target_content_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_content_relations_source_content_id_fkey"
            columns: ["source_content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_content_relations_target_content_id_fkey"
            columns: ["target_content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_content_revisions: {
        Row: {
          change_summary: string
          checksum: string
          content_id: string
          created_at: string
          created_by: string
          id: string
          revision_number: number
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          change_summary?: string
          checksum: string
          content_id: string
          created_at?: string
          created_by: string
          id?: string
          revision_number: number
          snapshot: NonNullable<Json>
        }
        Update: {
          change_summary?: string
          checksum?: string
          content_id?: string
          created_at?: string
          created_by?: string
          id?: string
          revision_number?: number
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "seo_content_revisions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_contents: {
        Row: {
          category_id: string | null
          content_type: string
          country_code: string | null
          created_at: string
          created_by: string
          id: string
          language_code: string
          last_meaningful_update_at: string | null
          last_reviewed_at: string | null
          last_reviewed_by: string | null
          next_review_at: string | null
          original_published_at: string | null
          published_revision_id: string | null
          review_revision_id: string | null
          slug: string
          status: string
          updated_at: string
          updated_by: string
          seo_private_content_json: Json | null
          seo_private_list_row: Json | null
        }
        ComputedFields: "seo_private_content_json" | "seo_private_list_row"
        Insert: {
          category_id?: string | null
          content_type: string
          country_code?: string | null
          created_at?: string
          created_by: string
          id?: string
          language_code: string
          last_meaningful_update_at?: string | null
          last_reviewed_at?: string | null
          last_reviewed_by?: string | null
          next_review_at?: string | null
          original_published_at?: string | null
          published_revision_id?: string | null
          review_revision_id?: string | null
          slug: string
          status?: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          category_id?: string | null
          content_type?: string
          country_code?: string | null
          created_at?: string
          created_by?: string
          id?: string
          language_code?: string
          last_meaningful_update_at?: string | null
          last_reviewed_at?: string | null
          last_reviewed_by?: string | null
          next_review_at?: string | null
          original_published_at?: string | null
          published_revision_id?: string | null
          review_revision_id?: string | null
          slug?: string
          status?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_contents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "seo_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_contents_published_revision_fk"
            columns: ["id", "published_revision_id"]
            isOneToOne: false
            referencedRelation: "seo_content_revisions"
            referencedColumns: ["content_id", "id"]
          },
          {
            foreignKeyName: "seo_contents_review_revision_fk"
            columns: ["id", "review_revision_id"]
            isOneToOne: false
            referencedRelation: "seo_content_revisions"
            referencedColumns: ["content_id", "id"]
          },
        ]
      }
      seo_keyword_clusters: {
        Row: {
          audience: string
          campaign_id: string
          content_type: string
          created_at: string
          id: string
          intent: string
          name: string
          primary_keyword: string
          priority: string
          reason: string
          recommended_url: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          campaign_id: string
          content_type: string
          created_at?: string
          id?: string
          intent: string
          name: string
          primary_keyword: string
          priority?: string
          reason: string
          recommended_url?: string
          topic: string
          updated_at?: string
        }
        Update: {
          audience?: string
          campaign_id?: string
          content_type?: string
          created_at?: string
          id?: string
          intent?: string
          name?: string
          primary_keyword?: string
          priority?: string
          reason?: string
          recommended_url?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_keyword_clusters_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_keyword_history: {
        Row: {
          action: string
          actor: string
          campaign_id: string
          created_at: string
          id: string
          keyword_id: string | null
          reason: string
          snapshot: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          campaign_id: string
          created_at?: string
          id?: string
          keyword_id?: string | null
          reason: string
          snapshot: NonNullable<Json>
          updated_at?: string
          version: number
        }
        Update: {
          action?: string
          actor?: string
          campaign_id?: string
          created_at?: string
          id?: string
          keyword_id?: string | null
          reason?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "seo_keyword_history_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keyword_history_keyword_id_fkey"
            columns: ["keyword_id"]
            isOneToOne: false
            referencedRelation: "seo_keywords"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_keyword_rankings: {
        Row: {
          country: string
          created_at: string
          device: string
          engine: string
          evidence: string
          id: string
          keyword_id: string
          observed_at: string
          position: number
          provider: string
          source_url: string
          target_url: string
          updated_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          device: string
          engine: string
          evidence: string
          id?: string
          keyword_id: string
          observed_at: string
          position: number
          provider: string
          source_url: string
          target_url: string
          updated_at?: string
          verified_by: string
        }
        Update: {
          country?: string
          created_at?: string
          device?: string
          engine?: string
          evidence?: string
          id?: string
          keyword_id?: string
          observed_at?: string
          position?: number
          provider?: string
          source_url?: string
          target_url?: string
          updated_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_keyword_rankings_keyword_id_fkey"
            columns: ["keyword_id"]
            isOneToOne: false
            referencedRelation: "seo_keywords"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_keywords: {
        Row: {
          audience: string
          campaign_id: string
          cluster_id: string | null
          cluster_role: string
          cms_content_id: string | null
          competitor: string
          country: string
          created_at: string
          discovery: string
          evidence: NonNullable<Json>
          id: string
          intent: string
          keyword: string
          language: string
          metrics: NonNullable<Json>
          opportunity: string
          priority: string
          researched_at: string
          review_reason: string
          reviewed_at: string | null
          reviewed_by: string | null
          run_id: string | null
          source: string
          status: string
          target_url: string
          task_id: string | null
          task_version: number | null
          topic: string
          updated_at: string
          verification: string
          version: number
        }
        ComputedFields: never
        Insert: {
          audience: string
          campaign_id: string
          cluster_id?: string | null
          cluster_role?: string
          cms_content_id?: string | null
          competitor?: string
          country: string
          created_at?: string
          discovery?: string
          evidence: NonNullable<Json>
          id?: string
          intent: string
          keyword: string
          language: string
          metrics?: NonNullable<Json>
          opportunity?: string
          priority: string
          researched_at: string
          review_reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          source: string
          status?: string
          target_url?: string
          task_id?: string | null
          task_version?: number | null
          topic: string
          updated_at?: string
          verification?: string
          version?: number
        }
        Update: {
          audience?: string
          campaign_id?: string
          cluster_id?: string | null
          cluster_role?: string
          cms_content_id?: string | null
          competitor?: string
          country?: string
          created_at?: string
          discovery?: string
          evidence?: NonNullable<Json>
          id?: string
          intent?: string
          keyword?: string
          language?: string
          metrics?: NonNullable<Json>
          opportunity?: string
          priority?: string
          researched_at?: string
          review_reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          run_id?: string | null
          source?: string
          status?: string
          target_url?: string
          task_id?: string | null
          task_version?: number | null
          topic?: string
          updated_at?: string
          verification?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "seo_keywords_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keywords_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "seo_keyword_clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keywords_cms_content_id_fkey"
            columns: ["cms_content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keywords_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_keywords_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_media: {
        Row: {
          alt_text: string
          attribution: string
          avif_path: string | null
          caption: string
          created_at: string
          created_by: string
          file_size_bytes: number
          height: number
          id: string
          mime_type: string
          original_path: string
          status: string
          webp_path: string
          width: number
          seo_private_media_json: Json | null
        }
        ComputedFields: "seo_private_media_json"
        Insert: {
          alt_text?: string
          attribution?: string
          avif_path?: string | null
          caption?: string
          created_at?: string
          created_by: string
          file_size_bytes: number
          height: number
          id?: string
          mime_type: string
          original_path: string
          status?: string
          webp_path: string
          width: number
        }
        Update: {
          alt_text?: string
          attribution?: string
          avif_path?: string | null
          caption?: string
          created_at?: string
          created_by?: string
          file_size_bytes?: number
          height?: number
          id?: string
          mime_type?: string
          original_path?: string
          status?: string
          webp_path?: string
          width?: number
        }
        Relationships: []
      }
      seo_publishing_history: {
        Row: {
          action: string
          actor_id: string
          content_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          new_status: string
          previous_status: string
          revision_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          content_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          new_status: string
          previous_status: string
          revision_id: string
          seq?: never
        }
        Update: {
          action?: string
          actor_id?: string
          content_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          new_status?: string
          previous_status?: string
          revision_id?: string
          seq?: never
        }
        Relationships: [
          {
            foreignKeyName: "seo_publishing_history_revision_fk"
            columns: ["content_id", "revision_id"]
            isOneToOne: false
            referencedRelation: "seo_content_revisions"
            referencedColumns: ["content_id", "id"]
          },
        ]
      }
      seo_studio_campaigns: {
        Row: {
          country: string
          created_at: string
          created_by: string
          id: string
          language: string
          name: string
          objective: string
          priority: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          created_by?: string
          id?: string
          language: string
          name: string
          objective: string
          priority: string
          status?: string
          updated_at?: string
        }
        Update: {
          country?: string
          created_at?: string
          created_by?: string
          id?: string
          language?: string
          name?: string
          objective?: string
          priority?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      seo_studio_decisions: {
        Row: {
          created_at: string
          created_by: string
          decision: string
          id: string
          reason: string
          reviewer_agent: number
          task_id: string
          task_version: number
          updated_at: string
          verification: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          decision: string
          id?: string
          reason: string
          reviewer_agent: number
          task_id: string
          task_version: number
          updated_at?: string
          verification?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          decision?: string
          id?: string
          reason?: string
          reviewer_agent?: number
          task_id?: string
          task_version?: number
          updated_at?: string
          verification?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_studio_decisions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_studio_records: {
        Row: {
          body: NonNullable<Json>
          campaign_id: string
          country: string
          created_at: string
          created_by: string
          id: string
          kind: string
          language: string
          reason: string
          registry_key: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          campaign_id: string
          country: string
          created_at?: string
          created_by?: string
          id?: string
          kind: string
          language: string
          reason: string
          registry_key: string
          updated_at?: string
          version: number
        }
        Update: {
          body?: NonNullable<Json>
          campaign_id?: string
          country?: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          language?: string
          reason?: string
          registry_key?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "seo_studio_records_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_studio_runs: {
        Row: {
          agent: number
          created_at: string
          created_by: string
          error: string
          id: string
          inputs: NonNullable<Json>
          model: string
          output: Json | null
          status: string
          task_id: string
          task_version: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent: number
          created_at?: string
          created_by?: string
          error?: string
          id: string
          inputs: NonNullable<Json>
          model: string
          output?: Json | null
          status?: string
          task_id: string
          task_version: number
          updated_at?: string
        }
        Update: {
          agent?: number
          created_at?: string
          created_by?: string
          error?: string
          id?: string
          inputs?: NonNullable<Json>
          model?: string
          output?: Json | null
          status?: string
          task_id?: string
          task_version?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seo_studio_runs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_studio_settings: {
        Row: {
          created_at: string
          execution_enabled: boolean
          id: boolean
          owner_instruction: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          execution_enabled?: boolean
          id?: boolean
          owner_instruction?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          execution_enabled?: boolean
          id?: boolean
          owner_instruction?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      seo_studio_skill_versions: {
        Row: {
          agents: number[]
          created_at: string
          created_by: string
          criteria: NonNullable<Json>
          enabled: boolean
          instructions: string
          name: string
          original_sha256: string
          reason: string
          sections: NonNullable<Json>
          slug: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          agents: number[]
          created_at?: string
          created_by: string
          criteria: NonNullable<Json>
          enabled: boolean
          instructions: string
          name: string
          original_sha256: string
          reason: string
          sections: NonNullable<Json>
          slug: string
          updated_at?: string
          version: number
        }
        Update: {
          agents?: number[]
          created_at?: string
          created_by?: string
          criteria?: NonNullable<Json>
          enabled?: boolean
          instructions?: string
          name?: string
          original_sha256?: string
          reason?: string
          sections?: NonNullable<Json>
          slug?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      seo_studio_tasks: {
        Row: {
          acceptance_criteria: string
          agent: number
          campaign_id: string
          cms_content_id: string | null
          created_at: string
          created_by: string
          deliverable: string
          dependencies: string[]
          evidence: string
          expected_deliverable: string
          id: string
          objective: string
          priority: string
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          acceptance_criteria: string
          agent: number
          campaign_id: string
          cms_content_id?: string | null
          created_at?: string
          created_by?: string
          deliverable?: string
          dependencies?: string[]
          evidence?: string
          expected_deliverable: string
          id?: string
          objective: string
          priority: string
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          acceptance_criteria?: string
          agent?: number
          campaign_id?: string
          cms_content_id?: string | null
          created_at?: string
          created_by?: string
          deliverable?: string
          dependencies?: string[]
          evidence?: string
          expected_deliverable?: string
          id?: string
          objective?: string
          priority?: string
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "seo_studio_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "seo_studio_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seo_studio_tasks_cms_content_id_fkey"
            columns: ["cms_content_id"]
            isOneToOne: false
            referencedRelation: "seo_contents"
            referencedColumns: ["id"]
          },
        ]
      }
      social_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_community_roles: {
        Row: {
          community_id: string
          created_at: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_community_roles_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_community_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_competition_maintenance: {
        Row: {
          id: boolean
          locked: boolean
          locked_at: string | null
          note: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          locked?: boolean
          locked_at?: string | null
          note?: string
        }
        Update: {
          id?: boolean
          locked?: boolean
          locked_at?: string | null
          note?: string
        }
        Relationships: []
      }
      social_competition_results: {
        Row: {
          awarded_xp: number
          competition_id: string
          finalized_at: string
          finalized_by: string | null
          method: string
          place: number
          submission_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_xp: number
          competition_id: string
          finalized_at?: string
          finalized_by?: string | null
          method: string
          place: number
          submission_id: string
          user_id: string
        }
        Update: {
          awarded_xp?: number
          competition_id?: string
          finalized_at?: string
          finalized_by?: string | null
          method?: string
          place?: number
          submission_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_competition_results_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_competition_results_finalized_by_fkey"
            columns: ["finalized_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_competition_results_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_competition_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_competition_settings: {
        Row: {
          competition_id: string
          entry_type: string
          entry_xp: number
          featured: boolean
          first_xp: number
          likes_mission_xp: number
          max_participants: number | null
          result_mode: string
          rules: string
          second_xp: number
          third_xp: number
          updated_at: string
          updated_by: string | null
          winner_count: number
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          entry_type?: string
          entry_xp?: number
          featured?: boolean
          first_xp?: number
          likes_mission_xp?: number
          max_participants?: number | null
          result_mode?: string
          rules?: string
          second_xp?: number
          third_xp?: number
          updated_at?: string
          updated_by?: string | null
          winner_count?: number
        }
        Update: {
          competition_id?: string
          entry_type?: string
          entry_xp?: number
          featured?: boolean
          first_xp?: number
          likes_mission_xp?: number
          max_participants?: number | null
          result_mode?: string
          rules?: string
          second_xp?: number
          third_xp?: number
          updated_at?: string
          updated_by?: string | null
          winner_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "social_competition_settings_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: true
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_competition_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_configuration: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: boolean
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: boolean
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "social_configuration_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_entries: {
        Row: {
          author_id: string | null
          author_name: string
          background_id: string | null
          body: string
          category: string
          community_id: string | null
          created_at: string
          ends_at: string | null
          id: string
          image_path: string | null
          kind: string
          language: string
          parent_id: string | null
          reward: number
          starts_at: string | null
          status: string
          system_event: string | null
          title: string
          updated_at: string
          winner_id: string | null
          social_entry_dto: Json | null
        }
        ComputedFields: "social_entry_dto"
        Insert: {
          author_id?: string | null
          author_name: string
          background_id?: string | null
          body: string
          category?: string
          community_id?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          image_path?: string | null
          kind: string
          language?: string
          parent_id?: string | null
          reward?: number
          starts_at?: string | null
          status?: string
          system_event?: string | null
          title?: string
          updated_at?: string
          winner_id?: string | null
        }
        Update: {
          author_id?: string | null
          author_name?: string
          background_id?: string | null
          body?: string
          category?: string
          community_id?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          image_path?: string | null
          kind?: string
          language?: string
          parent_id?: string | null
          reward?: number
          starts_at?: string | null
          status?: string
          system_event?: string | null
          title?: string
          updated_at?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_entries_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_entries_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_entries_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_entries_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_entry_owners: {
        Row: {
          entry_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          user_id: string
        }
        Update: {
          entry_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_entry_owners_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: true
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_entry_owners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_friendships: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_friendships_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_interactions: {
        Row: {
          author_name: string
          body: string
          competition_id: string | null
          created_at: string
          entry_id: string
          id: string
          kind: string
          parent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body?: string
          competition_id?: string | null
          created_at?: string
          entry_id: string
          id?: string
          kind: string
          parent_id?: string | null
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          competition_id?: string | null
          created_at?: string
          entry_id?: string
          id?: string
          kind?: string
          parent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_interactions_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_interactions_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "social_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_interactions_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "social_interactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_interactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_ledger: {
        Row: {
          actor_id: string
          amount: number
          created_at: string
          currency: string
          event_key: string | null
          id: string
          reason: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount: number
          created_at?: string
          currency: string
          event_key?: string | null
          id?: string
          reason: string
          request_id: string
          user_id: string
        }
        Update: {
          actor_id?: string
          amount?: number
          created_at?: string
          currency?: string
          event_key?: string | null
          id?: string
          reason?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_ledger_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_preferences: {
        Row: {
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_rate_windows: {
        Row: {
          actor_id: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          hits: number
          window_start: string
        }
        Update: {
          actor_id?: string
          hits?: number
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_rate_windows_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_requests: {
        Row: {
          actor_id: string
          created_at: string
          payload_hash: string
          request_id: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          payload_hash: string
          request_id: string
          result: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          created_at?: string
          payload_hash?: string
          request_id?: string
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "social_requests_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      social_user_badges: {
        Row: {
          badge: string
          earned_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          earned_at?: string
          user_id: string
        }
        Update: {
          badge?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_config_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_config_admins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_configuration_audit: {
        Row: {
          action: string
          administrator_id: string
          changed_names: string[]
          created_at: string
          id: string
          integration_identifier: string
          success: boolean
        }
        ComputedFields: never
        Insert: {
          action: string
          administrator_id: string
          changed_names?: string[]
          created_at?: string
          id?: string
          integration_identifier: string
          success: boolean
        }
        Update: {
          action?: string
          administrator_id?: string
          changed_names?: string[]
          created_at?: string
          id?: string
          integration_identifier?: string
          success?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "system_configuration_audit_administrator_id_fkey"
            columns: ["administrator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_integrations: {
        Row: {
          connection_status: string
          created_at: string
          display_name: string
          enabled: boolean
          identifier: string
          integration_type: string
          last_tested_at: string | null
          public_configuration: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          connection_status?: string
          created_at?: string
          display_name: string
          enabled?: boolean
          identifier: string
          integration_type: string
          last_tested_at?: string | null
          public_configuration?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          connection_status?: string
          created_at?: string
          display_name?: string
          enabled?: boolean
          identifier?: string
          integration_type?: string
          last_tested_at?: string | null
          public_configuration?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      system_latency_checks: {
        Row: {
          administrator_id: string
          command: string
          created_at: string
          id: string
          report: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          administrator_id: string
          command: string
          created_at?: string
          id?: string
          report: NonNullable<Json>
        }
        Update: {
          administrator_id?: string
          command?: string
          created_at?: string
          id?: string
          report?: NonNullable<Json>
        }
        Relationships: []
      }
      system_runtime_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value: NonNullable<Json>
          version?: number
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      system_secret_store: {
        Row: {
          ciphertext: string
          created_at: string
          iv: string
          key_version: string
          name: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          ciphertext: string
          created_at?: string
          iv: string
          key_version?: string
          name: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          ciphertext?: string
          created_at?: string
          iv?: string
          key_version?: string
          name?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_secret_store_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      yaarzo_admin_catalog_records: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          name: string
          section: string
          updated_at: string
          value: string
          version: number
          yaarzo_admin_catalog_dto: Json | null
        }
        ComputedFields: "yaarzo_admin_catalog_dto"
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          section: string
          updated_at?: string
          value?: string
          version?: number
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          section?: string
          updated_at?: string
          value?: string
          version?: number
        }
        Relationships: []
      }
      yaarzo_game_commands: {
        Row: {
          actor_id: string
          created_at: string
          request_id: string
          room_id: string
          snapshot: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          request_id: string
          room_id: string
          snapshot: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          request_id?: string
          room_id?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "yaarzo_game_commands_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yaarzo_game_commands_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "yaarzo_game_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      yaarzo_game_results: {
        Row: {
          completed_at: string
          created_at: string
          game_type: string
          match_id: string
          outcome: string
          placement: number
          room_id: string
          score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          created_at?: string
          game_type: string
          match_id: string
          outcome: string
          placement: number
          room_id: string
          score: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          game_type?: string
          match_id?: string
          outcome?: string
          placement?: number
          room_id?: string
          score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "yaarzo_game_results_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "yaarzo_game_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yaarzo_game_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      yaarzo_game_rooms: {
        Row: {
          created_at: string
          id: string
          snapshot: NonNullable<Json>
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          snapshot: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      yaarzo_game_transports: {
        Row: {
          created_at: string
          transport_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          transport_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          transport_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "yaarzo_game_transports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      yaarzo_radio_stations: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          name: string
          stream_url: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          stream_url: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          stream_url?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      yaarzo_room_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          request_id: string
          room_id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          request_id: string
          room_id: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          request_id?: string
          room_id?: string
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "yaarzo_room_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yaarzo_room_audit_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yaarzo_room_audit_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ai_social_begin: { Args: { _payload: Json }; Returns: Json }
      ai_social_command: { Args: { _payload: Json }; Returns: Json }
      ai_social_due: { Args: Record<PropertyKey, never>; Returns: Json }
      ai_social_finish: {
        Args: {
          _actor: string
          _ambiguous?: boolean
          _error?: string
          _id: string
          _output: Json
        }
        Returns: Json
      }
      ai_social_scheduled_begin: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      ai_social_snapshot: {
        Args: { _admin?: boolean; _persona?: string }
        Returns: Json
      }
      auth_login_attempt: {
        Args: { _ip_key: string; _name_key: string }
        Returns: boolean
      }
      chat_add_room_member: {
        Args: {
          _actor: string
          _role?: Database["public"]["Enums"]["chat_room_role"]
          _room_id: string
          _user_id: string
        }
        Returns: undefined
      }
      chat_admin_get_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      chat_admin_list_settings_audit: {
        Args: { _limit?: number }
        Returns: {
          changed_at: string
          changed_by: string
          changed_by_name: string
          new_value: Json
          old_value: Json
          setting: string
        }[]
      }
      chat_admin_messaging_history: {
        Args: { _id: string; _page?: number; _type: string }
        Returns: Json
      }
      chat_admin_messaging_page: {
        Args: { _page?: number; _search?: string; _type?: string }
        Returns: Json
      }
      chat_admin_set_messaging_permissions: {
        Args: { _changes: Json }
        Returns: Json
      }
      chat_admin_set_room_guest_access: {
        Args: { _allowed: boolean; _room_id: string }
        Returns: undefined
      }
      chat_admin_update_settings: { Args: { _changes: Json }; Returns: Json }
      chat_assert_messaging_permission: {
        Args: { _dm: boolean; _id: string; _type: string }
        Returns: undefined
      }
      chat_can_access_topic: { Args: { _topic: string }; Returns: boolean }
      chat_can_moderate_room: { Args: { _room_id: string }; Returns: boolean }
      chat_can_read_room: { Args: { _room_id: string }; Returns: boolean }
      chat_can_send_typing: { Args: { _topic: string }; Returns: boolean }
      chat_can_view_attachment: {
        Args: { _guest_id: string; _storage_path: string; _user_id: string }
        Returns: boolean
      }
      chat_claim_guest_session: {
        Args: { _guest_id: string; _user_id: string }
        Returns: number
      }
      chat_cleanup: { Args: Record<PropertyKey, never>; Returns: undefined }
      chat_convert_guest_account: {
        Args: { _token_hash: string; _user_id: string }
        Returns: Json
      }
      chat_create_guest_session: {
        Args: {
          _gender: string
          _ip_hash: string
          _nickname: string
          _token_hash: string
        }
        Returns: {
          expires_at: string
          gender: string
          id: string
          nickname: string
        }[]
      }
      chat_create_room: {
        Args: {
          _actor: string
          _allow_guests: boolean
          _description: string
          _name: string
          _password?: string
          _slug: string
          _visibility: Database["public"]["Enums"]["chat_room_visibility"]
        }
        Returns: string
      }
      chat_delete_message: {
        Args: { _guest_id: string; _message_id: string; _user_id: string }
        Returns: undefined
      }
      chat_delivery_state: {
        Args: {
          _conversation_id: string
          _message_ids: string[]
          _room_id: string
        }
        Returns: {
          device_count: number
          message_id: string
          read_count: number
          recipient_count: number
        }[]
      }
      chat_device_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      chat_device_lease: {
        Args: {
          _active: boolean
          _device_id: string
          _room_id: string
          _transport: string
        }
        Returns: undefined
      }
      chat_device_received: {
        Args: { _device_id: string; _message_ids: string[] }
        Returns: undefined
      }
      chat_dm_send_reason: {
        Args: { _conversation_id: string; _guest_id: string; _user_id: string }
        Returns: string
      }
      chat_edit_message: {
        Args: {
          _body: string
          _guest_id: string
          _message_id: string
          _user_id: string
        }
        Returns: {
          body: string | null
          client_message_id: string
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          id: string
          kind: string
          reply_to_id: string | null
          room_id: string | null
          sender_avatar_url: string | null
          sender_guest_id: string | null
          sender_name: string
          sender_user_id: string | null
          seq: number
        }
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      chat_end_presence: {
        Args: { _guest_id: string; _user_id: string }
        Returns: undefined
      }
      chat_gateway_dependencies: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      chat_get_client_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      chat_guest_gateway_lease: {
        Args: {
          _active: boolean
          _device_id: string
          _guest_id: string
          _room_id: string
        }
        Returns: undefined
      }
      chat_guest_gateway_presence: {
        Args: { _guest_id: string; _room_id: string; _user_id: string }
        Returns: {
          guest_id: string
        }[]
      }
      chat_guest_gateway_received: {
        Args: {
          _conversation_id: string
          _device_id: string
          _guest_id: string
          _message_ids: string[]
          _room_id: string
        }
        Returns: undefined
      }
      chat_guest_gateway_session: {
        Args: {
          _guest_id: string
          _nonce?: string
          _ticket_expires_at?: string
        }
        Returns: string
      }
      chat_guest_gateway_state: {
        Args: {
          _conversation_id: string
          _guest_id: string
          _message_ids: string[]
          _room_id: string
          _user_id: string
        }
        Returns: {
          device_count: number
          message_id: string
          read_count: number
          recipient_count: number
        }[]
      }
      chat_heartbeat: {
        Args: {
          _guest_id: string
          _room_id: string
          _status?: string
          _user_id: string
        }
        Returns: undefined
      }
      chat_is_conversation_member: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      chat_is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      chat_join_room: {
        Args: { _password?: string; _room_id: string; _user_id: string }
        Returns: string
      }
      chat_leave_room: {
        Args: { _room_id: string; _user_id: string }
        Returns: undefined
      }
      chat_list_conversations: {
        Args: { _guest_id: string; _user_id: string }
        Returns: {
          closed: boolean
          id: string
          last_body: string
          last_from_me: boolean
          last_message_at: string
          other_available: boolean
          other_guest_id: string
          other_name: string
          other_online: boolean
          other_user_id: string
          unread: number
        }[]
      }
      chat_list_device_presence: {
        Args: { _room_id: string; _user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          gender: string
          is_guest: boolean
          presence_key: string
          status: string
          user_id: string
        }[]
      }
      chat_list_messages: {
        Args: {
          _after_seq?: number
          _before_seq?: number
          _conversation_id: string
          _guest_id: string
          _limit?: number
          _room_id: string
          _user_id: string
        }
        Returns: {
          body: string | null
          client_message_id: string
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          id: string
          kind: string
          reply_to_id: string | null
          room_id: string | null
          sender_avatar_url: string | null
          sender_guest_id: string | null
          sender_name: string
          sender_user_id: string | null
          seq: number
        }[]
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      chat_list_presence: {
        Args: { _guest_id: string; _room_id: string; _user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          gender: string
          is_guest: boolean
          last_seen_at: string
          presence_key: string
          status: string
          user_id: string
        }[]
      }
      chat_mark_read: {
        Args: {
          _conversation_id: string
          _room_id: string
          _seq: number
          _user_id: string
        }
        Returns: undefined
      }
      chat_mark_read_guest: {
        Args: { _conversation_id: string; _guest_id: string; _seq: number }
        Returns: undefined
      }
      chat_moderate: {
        Args: {
          _action: Database["public"]["Enums"]["chat_mod_action"]
          _actor: string
          _duration?: string
          _message_id: string
          _reason?: string
          _room_id: string
          _target_guest: string
          _target_user: string
        }
        Returns: string
      }
      chat_offline_members: {
        Args: {
          _guest_id: string
          _offset?: number
          _room_id: string
          _search?: string
          _user_id: string
        }
        Returns: {
          avatar_url: string
          display_name: string
          gender: string
          user_id: string
          username: string
        }[]
      }
      chat_open_dm: {
        Args: { _from: string; _to: string }
        Returns: {
          can_send: boolean
          conversation_id: string
          reason: string
        }[]
      }
      chat_open_dm_any: {
        Args: {
          _from_guest: string
          _from_user: string
          _to_guest: string
          _to_user: string
        }
        Returns: {
          can_send: boolean
          conversation_id: string
          reason: string
        }[]
      }
      chat_report: {
        Args: {
          _message_id: string
          _reason: string
          _reporter: string
          _target_guest: string
          _target_user: string
        }
        Returns: string
      }
      chat_resolve_guest_session: {
        Args: { _token_hash: string }
        Returns: {
          expires_at: string
          gender: string
          id: string
          nickname: string
        }[]
      }
      chat_resolve_report: {
        Args: {
          _actor: string
          _report_id: string
          _status: Database["public"]["Enums"]["chat_report_status"]
        }
        Returns: undefined
      }
      chat_revoke_guest_session: {
        Args: { _token_hash: string }
        Returns: undefined
      }
      chat_send_message: {
        Args: {
          _attachments?: Json
          _body: string
          _client_message_id: string
          _conversation_id: string
          _guest_id: string
          _reply_to_id?: string
          _room_id: string
          _user_id: string
        }
        Returns: {
          body: string | null
          client_message_id: string
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          id: string
          kind: string
          reply_to_id: string | null
          room_id: string | null
          sender_avatar_url: string | null
          sender_guest_id: string | null
          sender_name: string
          sender_user_id: string | null
          seq: number
        }
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      chat_set_block: {
        Args: { _blocked: boolean; _target: string; _user_id: string }
        Returns: undefined
      }
      chat_set_conversation_closed: {
        Args: {
          _closed: boolean
          _conversation_id: string
          _guest_id: string
          _user_id: string
        }
        Returns: boolean
      }
      chat_set_dm_block: {
        Args: {
          _blocked: boolean
          _guest_id: string
          _target_guest: string
          _target_user: string
          _user_id: string
        }
        Returns: undefined
      }
      chat_set_dm_privacy: {
        Args: {
          _user_id: string
          _value: Database["public"]["Enums"]["chat_dm_privacy"]
        }
        Returns: undefined
      }
      chat_toggle_reaction: {
        Args: { _emoji: string; _message_id: string; _user_id: string }
        Returns: boolean
      }
      current_user_has_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      dashboard_claim_guest_visibility: {
        Args: { _guest_id: string; _user_id: string }
        Returns: boolean
      }
      dashboard_get_visibility: {
        Args: { _guest_id: string; _user_id: string }
        Returns: Json
      }
      dashboard_set_visibility: {
        Args: { _changes: Json; _guest_id: string; _user_id: string }
        Returns: Json
      }
      seo_admin_approval_queue: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      seo_admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      seo_admin_get_content: { Args: { _content_id: string }; Returns: Json }
      seo_admin_get_revision: { Args: { _revision_id: string }; Returns: Json }
      seo_admin_latest_documents: { Args: { _limit: number }; Returns: Json }
      seo_admin_list_categories: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      seo_admin_list_contents: {
        Args: {
          _content_type: string
          _country_code: string
          _language_code: string
          _page: number
          _search: string
          _status: string
        }
        Returns: Json
      }
      seo_admin_list_media: {
        Args: { _page: number; _search: string; _status: string }
        Returns: Json
      }
      seo_admin_review_schedule: {
        Args: {
          _before: string
          _content_type: string
          _country_code: string
          _language_code: string
        }
        Returns: Json
      }
      seo_admin_validation_context: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      seo_complete_review: {
        Args: { _content_id: string; _next_review_at: string }
        Returns: Json
      }
      seo_create_content: {
        Args: {
          _category_id: string
          _change_summary: string
          _content_type: string
          _country_code: string
          _language_code: string
          _slug: string
          _snapshot: Json
        }
        Returns: Json
      }
      seo_delete_category: { Args: { _id: string }; Returns: Json }
      seo_get_public_content: {
        Args: { _content_type: string; _slug: string }
        Returns: Json
      }
      seo_keyword_command: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_keyword_snapshot: {
        Args: {
          _campaign?: string
          _country?: string
          _intent?: string
          _page?: number
          _priority?: string
          _search?: string
          _section?: string
          _sort?: string
          _status?: string
        }
        Returns: Json
      }
      seo_list_public_content: {
        Args: { _category_slug: string; _content_type: string; _page: number }
        Returns: Json
      }
      seo_private_checksum: { Args: { _snapshot: Json }; Returns: string }
      seo_private_content_json: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["seo_contents"]["Row"],
            Database["public"]["Tables"]["seo_contents"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      seo_private_latest_decision: {
        Args: { _revision_id: string }
        Returns: string
      }
      seo_private_list_row: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["seo_contents"]["Row"],
            Database["public"]["Tables"]["seo_contents"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      seo_private_media_alt_gaps: { Args: { _snapshot: Json }; Returns: number }
      seo_private_media_ids: { Args: { _snapshot: Json }; Returns: string[] }
      seo_private_media_json: {
        Args: {
          m: Omit<
            Database["public"]["Tables"]["seo_media"]["Row"],
            Database["public"]["Tables"]["seo_media"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      seo_private_public_media: {
        Args: { _roles: string[]; _snapshot: Json }
        Returns: Json
      }
      seo_private_public_media_authorized: {
        Args: { _media_id: string; _variant: string }
        Returns: boolean
      }
      seo_private_publish_guard: {
        Args: { _checksum: string; _content_id: string; _revision_id: string }
        Returns: undefined
      }
      seo_private_require_admin: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      seo_private_reserved_slugs: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      seo_private_revision_json: {
        Args: {
          _with_snapshot: boolean
          r: Omit<
            Database["public"]["Tables"]["seo_content_revisions"]["Row"],
            Database["public"]["Tables"]["seo_content_revisions"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      seo_private_sync_associations: {
        Args: { _content_id: string; _snapshot: Json }
        Returns: undefined
      }
      seo_public_sitemap: { Args: Record<PropertyKey, never>; Returns: Json }
      seo_publish_check: {
        Args: { _checksum: string; _content_id: string; _revision_id: string }
        Returns: Json
      }
      seo_publish_revision: {
        Args: {
          _checksum: string
          _content_id: string
          _meaningful: boolean
          _revision_id: string
        }
        Returns: Json
      }
      seo_record_approval: {
        Args: {
          _content_id: string
          _decision: string
          _notes: string
          _revision_id: string
        }
        Returns: Json
      }
      seo_record_media: {
        Args: {
          _alt_text: string
          _attribution: string
          _avif_path: string
          _caption: string
          _file_size_bytes: number
          _height: number
          _id: string
          _mime_type: string
          _original_path: string
          _webp_path: string
          _width: number
        }
        Returns: Json
      }
      seo_restore_content: { Args: { _content_id: string }; Returns: Json }
      seo_rollback_content: {
        Args: {
          _content_id: string
          _expected_revision_number: number
          _revision_id: string
        }
        Returns: Json
      }
      seo_save_category: {
        Args: {
          _description: string
          _enabled: boolean
          _id: string
          _name: string
          _parent_id: string
          _slug: string
        }
        Returns: Json
      }
      seo_save_revision: {
        Args: {
          _change_summary: string
          _content_id: string
          _expected_revision_number: number
          _snapshot: Json
        }
        Returns: Json
      }
      seo_set_media_archived: {
        Args: { _archived: boolean; _id: string }
        Returns: Json
      }
      seo_studio_begin_skill_run: { Args: { _data: Json }; Returns: Json }
      seo_studio_command: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_studio_finish_run: {
        Args: { _error: string; _id: string; _output: Json; _status: string }
        Returns: Json
      }
      seo_studio_private_command: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_studio_private_dispatch: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_studio_private_v1_command: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_studio_private_v2_command: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      seo_studio_registry: { Args: { _page?: number }; Returns: Json }
      seo_studio_skill_save: { Args: { _data: Json }; Returns: Json }
      seo_studio_skill_snapshot: { Args: { _page?: number }; Returns: Json }
      seo_studio_snapshot: {
        Args: { _campaign?: string; _page?: number }
        Returns: Json
      }
      seo_submit_revision: {
        Args: { _content_id: string; _revision_id: string }
        Returns: Json
      }
      seo_unpublish_content: {
        Args: { _action: string; _content_id: string; _reason: string }
        Returns: Json
      }
      seo_update_content_settings: {
        Args: {
          _category_id: string
          _content_id: string
          _country_code: string
          _language_code: string
          _slug: string
        }
        Returns: Json
      }
      seo_update_media: {
        Args: {
          _alt_text: string
          _attribution: string
          _caption: string
          _id: string
        }
        Returns: Json
      }
      social_award_badges: { Args: { _user: string }; Returns: undefined }
      social_caller_banned: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      social_can_read_entry: { Args: { _id: string }; Returns: boolean }
      social_community_members: {
        Args: { _community_id: string; _page?: number }
        Returns: Json
      }
      social_competition_configure: {
        Args: { _competition: string; _settings: Json }
        Returns: Json
      }
      social_competition_finalize: {
        Args: {
          _competition: string
          _first: string
          _second?: string
          _third?: string
        }
        Returns: Json
      }
      social_competition_maintenance_check: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      social_competition_progress: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      social_competition_record_place: {
        Args: {
          _actor: string
          _competition: string
          _method: string
          _notify: boolean
          _owner: string
          _place: number
          _submission: string
          _xp: number
        }
        Returns: undefined
      }
      social_competition_streak: {
        Args: { _user: string }
        Returns: {
          best_streak: number
          current_streak: number
        }[]
      }
      social_entry_dto: {
        Args: {
          e: Omit<
            Database["public"]["Tables"]["social_entries"]["Row"],
            Database["public"]["Tables"]["social_entries"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      social_entry_self_visible: { Args: { _id: string }; Returns: boolean }
      social_execute: {
        Args: { _action: string; _payload: Json }
        Returns: Json
      }
      social_flag: { Args: { _key: string }; Returns: boolean }
      social_is_community_member: { Args: { _id: string }; Returns: boolean }
      social_owns_entry: { Args: { _id: string }; Returns: boolean }
      social_page: {
        Args: {
          _admin?: boolean
          _entry_id?: string
          _filter?: string
          _page?: number
          _period?: string
          _search?: string
          _section: string
        }
        Returns: Json
      }
      social_visible_xp: {
        Args: { _profile_id: string; _since?: string }
        Returns: number
      }
      system_commit_configuration: {
        Args: {
          _action: string
          _actor: string
          _expected?: number
          _identifier: string
          _public: Json
          _secret?: Json
          _status?: string
        }
        Returns: Json
      }
      system_is_config_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      system_public_runtime: { Args: Record<PropertyKey, never>; Returns: Json }
      system_schema_readiness: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      yaarzo_admin_activity: {
        Args: { _page?: number; _search?: string }
        Returns: Json
      }
      yaarzo_admin_catalog: {
        Args: { _page?: number; _search?: string; _section: string }
        Returns: Json
      }
      yaarzo_admin_catalog_dto: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["yaarzo_admin_catalog_records"]["Row"],
            Database["public"]["Tables"]["yaarzo_admin_catalog_records"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      yaarzo_admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      yaarzo_admin_security: { Args: Record<PropertyKey, never>; Returns: Json }
      yaarzo_game_commit: {
        Args: {
          _actor: string
          _request: string
          _results: Json
          _room: string
          _snapshot: Json
          _transport: string
          _version: number
        }
        Returns: Json
      }
      yaarzo_game_leaderboard: {
        Args: { _friends?: boolean; _game?: string; _page?: number }
        Returns: Json
      }
      yaarzo_manage_room: {
        Args: { _action: string; _payload: Json }
        Returns: Json
      }
      yaarzo_private_username_available: {
        Args: { _username: string }
        Returns: boolean
      }
      yaarzo_private_username_email: {
        Args: { _username: string }
        Returns: string
      }
      yaarzo_radio_list: { Args: Record<PropertyKey, never>; Returns: Json }
      yaarzo_radio_save: { Args: { _payload: Json }; Returns: Json }
      yaarzo_save_admin_catalog: { Args: { _payload: Json }; Returns: Json }
      yaarzo_save_notification_preferences: {
        Args: { _desktop: boolean; _sound: boolean }
        Returns: Json
      }
      yaarzo_set_global_role: { Args: { _payload: Json }; Returns: Json }
      yaarzo_set_notification_preference: {
        Args: { _key: string; _value: boolean }
        Returns: Json
      }
      yaarzo_username_valid: { Args: { _username: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      chat_dm_privacy: "everyone" | "nobody"
      chat_edit_mode: "anytime" | "within_window" | "disabled"
      chat_mod_action:
        | "mute"
        | "unmute"
        | "kick"
        | "ban"
        | "unban"
        | "delete_message"
        | "warn"
      chat_private_room_creation: "registered" | "staff_only"
      chat_private_room_join: "password_or_invite" | "invite_only"
      chat_report_status: "open" | "reviewing" | "resolved" | "dismissed"
      chat_restriction: "mute" | "ban"
      chat_room_role: "owner" | "moderator" | "member"
      chat_room_visibility: "public" | "private"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      chat_dm_privacy: ["everyone", "nobody"],
      chat_edit_mode: ["anytime", "within_window", "disabled"],
      chat_mod_action: [
        "mute",
        "unmute",
        "kick",
        "ban",
        "unban",
        "delete_message",
        "warn",
      ],
      chat_private_room_creation: ["registered", "staff_only"],
      chat_private_room_join: ["password_or_invite", "invite_only"],
      chat_report_status: ["open", "reviewing", "resolved", "dismissed"],
      chat_restriction: ["mute", "ban"],
      chat_room_role: ["owner", "moderator", "member"],
      chat_room_visibility: ["public", "private"],
    },
  },
} as const
