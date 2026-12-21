import { createContext, useContext, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import { useYaarzoChat, type YaarzoChatState } from "@/hooks/use-yaarzo-chat";

const ChatContext = createContext<YaarzoChatState | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const chat = useYaarzoChat();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signOut = async () => {
    const registered = chat.me.kind === "user";
    await queryClient.cancelQueries();
    queryClient.clear();
    const success = await chat.signOut();
    if (success && registered) await navigate({ to: "/", replace: true });
    return success;
  };
  return <ChatContext.Provider value={{ ...chat, signOut }}>{children}</ChatContext.Provider>;
}

export function useChat(): YaarzoChatState {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used inside ChatProvider");
  return ctx;
}

/** Returns the chat state when a ChatProvider is present, otherwise null. */
export function useOptionalChat(): YaarzoChatState | null {
  return useContext(ChatContext);
}
