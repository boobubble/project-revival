// Client-safe shapes and input validation for Admin Panel → Chat Settings.
// The database (chat_settings, chat_rate_limit_settings) is the only source of
// the live values and re-validates every change; nothing here is enforced.
import { z } from "zod";

export const RATE_LIMIT_ACTIONS = [
  "message",
  "guest_session_ip",
  "room_create",
  "private_room_join",
  "dm_create",
  "report",
  "reaction",
] as const;
export type RateLimitAction = (typeof RATE_LIMIT_ACTIONS)[number];

export const rateLimitLabels: Record<RateLimitAction, { label: string; help: string }> = {
  message: { label: "Messages per sender", help: "Per registered user or guest." },
  guest_session_ip: {
    label: "Guest sessions per IP",
    help: "New guest sign-ins from one network.",
  },
  room_create: { label: "Room creation per user", help: "New rooms one user can create." },
  private_room_join: { label: "Private room join attempts", help: "Password attempts per user." },
  dm_create: { label: "New DMs per user", help: "New conversations a user can start." },
  report: { label: "Reports per user", help: "Reports one user can file." },
  reaction: { label: "Reactions per user", help: "Reactions one user can add." },
};

const rateLimitSchema = z.object({
  max_count: z.number().int().min(1).max(10000),
  window_seconds: z.number().int().min(1).max(86400),
});

export const chatBehaviourSchema = z.object({
  guest_session_hours: z.number().int().min(1).max(168),
  kick_minutes: z.number().int().min(1).max(10080),
  message_edit_mode: z.enum(["anytime", "within_window", "disabled"]),
  message_edit_window_minutes: z.number().int().min(1).max(1440),
  guest_access_enabled: z.boolean(),
  new_public_rooms_allow_guests: z.boolean(),
  dm_allow_nobody_option: z.boolean(),
  dm_default_privacy: z.enum(["everyone", "nobody"]),
  private_room_creation: z.enum(["registered", "staff_only"]),
  private_room_join: z.enum(["password_or_invite", "invite_only"]),
});
export type ChatBehaviourSettings = z.infer<typeof chatBehaviourSchema>;

export const chatRoomGuestSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  visibility: z.enum(["public", "private"]),
  allow_guests: z.boolean(),
});
export type ChatRoomGuestAccess = z.infer<typeof chatRoomGuestSchema>;

export const chatAdminSettingsSchema = z.object({
  settings: chatBehaviourSchema,
  rate_limits: z.object(
    Object.fromEntries(RATE_LIMIT_ACTIONS.map((a) => [a, rateLimitSchema])) as Record<
      RateLimitAction,
      typeof rateLimitSchema
    >,
  ),
  rooms: z.array(chatRoomGuestSchema),
});
export type ChatAdminSettings = z.infer<typeof chatAdminSettingsSchema>;

const rateLimitPatchSchema = rateLimitSchema.partial().strict();

// Partial update: only the fields the admin changed are sent.
export const chatSettingsUpdateSchema = z
  .object({
    settings: chatBehaviourSchema.partial().strict().optional(),
    rate_limits: z
      .object(
        Object.fromEntries(
          RATE_LIMIT_ACTIONS.map((a) => [a, rateLimitPatchSchema.optional()]),
        ) as Record<RateLimitAction, z.ZodOptional<typeof rateLimitPatchSchema>>,
      )
      .strict()
      .optional(),
  })
  .strict();
export type ChatSettingsUpdate = z.infer<typeof chatSettingsUpdateSchema>;

export const chatSettingsAuditSchema = z.array(
  z.object({
    changed_at: z.string(),
    changed_by_name: z.string().nullable(),
    setting: z.string(),
    // Serialised to text so the value crosses the server boundary as plain data
    old_value: z.unknown().transform((v) => JSON.stringify(v ?? null)),
    new_value: z.unknown().transform((v) => JSON.stringify(v ?? null)),
  }),
);
export type ChatSettingsAuditEntry = z.infer<typeof chatSettingsAuditSchema>[number];

export type AdminResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: "not_installed" | "forbidden" | "invalid" | "unavailable";
      message: string;
    };
