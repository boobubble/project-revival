import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  chatAdminSettingsSchema,
  chatSettingsAuditSchema,
  chatSettingsUpdateSchema,
} from "./chat-settings";
import { callAdminRpc } from "./chat-settings.server";

// Every function runs as the signed-in user; the database refuses non-admins.
export const getChatAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    callAdminRpc(context.supabase, "chat_admin_get_settings", undefined, (d) =>
      chatAdminSettingsSchema.parse(d),
    ),
  );

export const updateChatAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => chatSettingsUpdateSchema.parse(d))
  .handler(async ({ context, data }) =>
    callAdminRpc(context.supabase, "chat_admin_update_settings", { _changes: data }, (d) =>
      chatAdminSettingsSchema.parse(d),
    ),
  );

export const setChatRoomGuestAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ roomId: z.string().uuid(), allowed: z.boolean() }).parse(d),
  )
  .handler(async ({ context, data }) =>
    callAdminRpc(
      context.supabase,
      "chat_admin_set_room_guest_access",
      { _room_id: data.roomId, _allowed: data.allowed },
      () => true as const,
    ),
  );

export const listChatSettingsAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    callAdminRpc(context.supabase, "chat_admin_list_settings_audit", { _limit: 30 }, (d) =>
      chatSettingsAuditSchema.parse(d),
    ),
  );
