import { z } from "zod";

export const messagingSearchSchema = z.object({
  q: z.string().max(100).optional(),
  type: z.string().optional(),
  page: z.coerce.number().optional(),
});
export const messagingPageSchema = z.object({
  search: z.string().max(100).default(""),
  type: z.enum(["all", "user", "guest"]).default("all"),
  page: z.number().int().min(0).max(10000).default(0),
});
export const messagingTargetSchema = z.object({
  target_type: z.enum(["user", "guest"]),
  target_id: z.string().uuid(),
});
export const messagingChangeSchema = messagingTargetSchema.extend({
  version: z.number().int().min(0),
  lobby_allowed: z.boolean(),
  dm_allowed: z.boolean(),
  reason: z.string().trim().max(500),
});
export const messagingChangesSchema = z
  .array(messagingChangeSchema)
  .min(1)
  .max(30)
  .refine(
    (rows) => new Set(rows.map((r) => `${r.target_type}:${r.target_id}`)).size === rows.length,
    "Each identity may appear only once.",
  );
export const messagingRowSchema = messagingChangeSchema.extend({
  name: z.string(),
  username: z.string().nullable(),
  avatar_url: z.string().nullable(),
  expires_at: z.string().nullable(),
});
export const messagingAuditSchema = messagingTargetSchema.extend({
  id: z.string().uuid(),
  permission: z.enum(["lobby", "dm"]),
  old_allowed: z.boolean(),
  new_allowed: z.boolean(),
  admin_id: z.string().uuid(),
  reason: z.string(),
  created_at: z.string(),
});
export type MessagingRow = z.infer<typeof messagingRowSchema>;
export type MessagingChange = z.infer<typeof messagingChangeSchema>;
export type MessagingAudit = z.infer<typeof messagingAuditSchema>;
