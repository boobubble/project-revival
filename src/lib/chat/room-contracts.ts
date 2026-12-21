import { z } from "zod";
export const roomMemberSchema = z.object({
  userId: z.string().uuid(),
  name: z.string(),
  role: z.enum(["owner", "moderator", "member"]),
  joinedAt: z.string(),
});
export const roomDetailsSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  topic: z.string().nullable(),
  visibility: z.enum(["public", "private"]),
  ownerId: z.string().uuid().nullable(),
  members: z.array(roomMemberSchema),
  hasMore: z.boolean(),
  canManage: z.boolean(),
});
export type RoomDetails = z.infer<typeof roomDetailsSchema>;
export const roomActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      roomId: z.string().uuid(),
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(280),
      topic: z.string().trim().max(160),
      requestId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("transfer"),
      roomId: z.string().uuid(),
      targetUserId: z.string().uuid(),
      requestId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("remove-member"),
      roomId: z.string().uuid(),
      targetUserId: z.string().uuid(),
      requestId: z.string().uuid(),
    })
    .strict(),
]);
export type RoomAction = z.infer<typeof roomActionSchema>;
export type RoomActionDraft = RoomAction extends infer Action
  ? Action extends RoomAction
    ? Omit<Action, "requestId">
    : never
  : never;
