// Browser notifications for unread chat messages.
import { useEffect, useRef } from "react";
import { useChat } from "@/components/chat/chat-context";
import { requestNotificationPermission, showNotification } from "@/lib/chat/notifications";

export function useChatNotifications() {
  const { me, messages, conversations } = useChat();
  const requested = useRef(false);
  const lastSeq = useRef(0);

  // Ask for notification permission once, after the user is identified.
  useEffect(() => {
    if (me.kind !== "none" && !requested.current) {
      requested.current = true;
      void requestNotificationPermission();
    }
  }, [me.kind]);

  // The tab icon badge belongs to NotificationFavicon alone; this only reports the count.
  const totalUnread = conversations.reduce((sum, c) => sum + (c.unread ?? 0), 0);

  // Native notification for a new incoming message while the tab is hidden.
  useEffect(() => {
    if (me.kind === "none" || messages.length === 0) return;
    const incoming = messages.filter((m) => !m.senderUserId || m.senderUserId !== me.id);
    const newest = incoming[incoming.length - 1];
    const newestSeq = newest?.seq ?? 0;
    if (newest && newestSeq > lastSeq.current) {
      lastSeq.current = newestSeq;
      if (document.visibilityState !== "visible") {
        showNotification(`New message from ${newest.senderName}`, {
          body: newest.body || "New message",
          tag: `yaarzo-${newest.clientMessageId}`,
          icon: "/favicon.png",
        });
      }
    }
  }, [messages, me]);

  return { totalUnread };
}
