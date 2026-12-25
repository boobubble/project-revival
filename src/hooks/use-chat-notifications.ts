// Global NotificationFavicon owns opt-in desktop alerts and sounds, including outside chat.
import { useChat } from "@/components/chat/chat-context";
export function useChatNotifications() {
  const { conversations } = useChat();
  return { totalUnread: conversations.reduce((sum, c) => sum + (c.unread ?? 0), 0) };
}
