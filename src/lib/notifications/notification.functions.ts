import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const notificationPreferenceSchema = z.object({ key: z.enum(["sound_notifications", "desktop_notifications"]), value: z.boolean() }).strict();

export const getNotificationState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadNotificationState } = await import("./notification-state.server");
    return loadNotificationState(context.supabase, context.userId);
  });

export const saveNotificationPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => notificationPreferenceSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const result = await context.supabase.rpc("yaarzo_set_notification_preference", {
      _key: data.key, _value: data.value,
    });
    if (result.error) throw new Error("Notification preferences could not be saved. Please retry.");
    return { saved: true as const };
  });
