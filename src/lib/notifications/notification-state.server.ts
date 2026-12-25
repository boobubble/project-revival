import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { countByCategory, type NotificationState } from "./notification-state";

/** Reads the verified caller's own unread notifications, unread direct messages and switches. */
export async function loadNotificationState(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<NotificationState> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [rows, settings, memberships] = await Promise.all([
    client
      .from("social_notifications")
      .select("id,link")
      .eq("user_id", userId)
      .is("read_at", null)
      .limit(500),
    supabaseAdmin.from("social_preferences").select("settings").eq("user_id", userId).maybeSingle(),
    supabaseAdmin
      .from("chat_conversation_members")
      .select("conversation_id")
      .eq("user_id", userId)
      .is("hidden_at", null),
  ]);
  if (rows.error || settings.error || memberships.error) throw new Error("Notification state could not be loaded. Please retry.");
  const counts = countByCategory(rows.data ?? []);
  const ids = (memberships.data ?? []).map((m) => m.conversation_id);
  if (ids.length) {
    const pointers = await supabaseAdmin
      .from("chat_read_pointers")
      .select("conversation_id,last_read_seq")
      .eq("user_id", userId)
      .in("conversation_id", ids);
    if (pointers.error) throw new Error("Unread messages could not be loaded. Please retry.");
    {
      const read = new Map((pointers.data ?? []).map((p) => [p.conversation_id, p.last_read_seq]));
      const unread = await Promise.all(
        ids.map(async (id) => {
          const { count, error } = await supabaseAdmin
            .from("chat_messages")
            .select("id", { count: "exact", head: true })
            .eq("conversation_id", id)
            .neq("sender_user_id", userId)
            .gt("seq", read.get(id) ?? 0)
            .is("deleted_at", null);
          if (error) throw new Error("Unread messages could not be loaded. Please retry.");
          return count ?? 0;
        }),
      );
      counts.messages = unread.reduce((total, value) => total + value, 0);
    }
  }
  const preferences: Record<string, boolean> = {};
  const stored = settings.error ? null : settings.data?.settings;
  if (stored && typeof stored === "object" && !Array.isArray(stored))
    for (const [key, value] of Object.entries(stored))
      if (typeof value === "boolean") preferences[key] = value;
  return { counts, preferences };
}
