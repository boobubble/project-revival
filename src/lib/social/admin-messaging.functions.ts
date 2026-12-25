import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  messagingPageSchema,
  messagingChangesSchema,
  messagingTargetSchema,
  messagingRowSchema,
  messagingAuditSchema,
} from "./admin-messaging";

export const loadMessagingPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(messagingPageSchema)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const result = await context.supabase.rpc("chat_admin_messaging_page", {
      _search: data.search,
      _type: data.type,
      _page: data.page,
    });
    if (result.error)
      throw new Error(
        "Messaging permissions could not be loaded. Check administrator access and retry.",
      );
    const { rows } = z.object({ rows: z.array(messagingRowSchema) }).parse(result.data);
    return { rows: rows.slice(0, 30), hasMore: rows.length > 30 };
  });

export const saveMessagingPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(messagingChangesSchema)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const result = await context.supabase.rpc("chat_admin_set_messaging_permissions", {
      _changes: data,
    });
    if (result.error)
      return {
        ok: false as const,
        error: result.error.message.includes("permission_conflict")
          ? "Permissions changed elsewhere. Reload the list before saving again."
          : "Permissions were not saved. Check administrator access and retry.",
      };
    z.object({ saved: z.literal(true) }).parse(result.data);
    return { ok: true as const };
  });

export const loadMessagingHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(messagingTargetSchema.extend({ page: z.number().int().min(0).max(10000) }))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const result = await context.supabase.rpc("chat_admin_messaging_history", {
      _type: data.target_type,
      _id: data.target_id,
      _page: data.page,
    });
    if (result.error) throw new Error("Permission history could not be loaded.");
    const { rows } = z.object({ rows: z.array(messagingAuditSchema) }).parse(result.data);
    return { rows: rows.slice(0, 30), hasMore: rows.length > 30 };
  });
