import { z } from "zod";

// Client-side validation mirrors existing service inputs; it never authorizes a caller.
export const adminDraftSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("resolve-report"),
    id: z.string().uuid(),
    status: z.enum(["open", "reviewing", "resolved", "dismissed"]),
  }),
  z.object({
    action: z.literal("add-member"),
    roomId: z.string().uuid(),
    userId: z.string().uuid({ error: "Choose a valid user." }),
    role: z.enum(["member", "moderator"]),
  }),
  z.object({
    action: z.literal("role"),
    userId: z.string().uuid({ error: "Choose a valid user." }),
    role: z.enum(["admin", "moderator", "user"]),
    operation: z.enum(["grant", "revoke"]),
    requestId: z.string().uuid(),
  }),
]);
