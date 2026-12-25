import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isChatDoorbell } from "./realtime-events";

type Subscription = { listeners: Set<() => void>; channel: RealtimeChannel | null; closed: boolean };
const subscriptions = new Map<string, Subscription>();

/** Share one private user topic across chat and global notifications; last owner cleans it up. */
export function subscribePersonalUnread(userId: string, listener: () => void): () => void {
  let entry = subscriptions.get(userId);
  if (!entry) {
    entry = { listeners: new Set(), channel: null, closed: false };
    subscriptions.set(userId, entry);
    const current = entry;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (current.closed || data.session?.user.id !== userId) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (current.closed) return;
      const channel = supabase.channel(`user:${userId}`, { config: { private: true } });
      current.channel = channel;
      let subscribed = false;
      channel.on("broadcast", { event: "dm_unread" }, ({ payload }) => {
        if (!current.closed && isChatDoorbell("dm_unread", payload))
          for (const fn of current.listeners) fn();
      }).subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (subscribed && !current.closed) for (const fn of current.listeners) fn();
          subscribed = true;
        }
      });
    }).catch(() => undefined);
  }
  entry.listeners.add(listener);
  const current = entry;
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size) return;
    current.closed = true;
    subscriptions.delete(userId);
    if (current.channel) void supabase.removeChannel(current.channel);
  };
}
