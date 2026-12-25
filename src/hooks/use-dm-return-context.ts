import { useEffect, useRef } from "react";
import type { ChatTarget } from "./use-yaarzo-chat";

export type DmReturnContext = {
  active: string;
  target: ChatTarget | null;
  membersOpen: boolean;
  membersDesktop: boolean;
};

/** Remembers the original non-DM screen, not another DM or another account. */
export function useDmReturnContext(context: DmReturnContext, revision: number) {
  const previous = useRef<DmReturnContext | null>(null);
  useEffect(() => { previous.current = null; }, [revision]);
  const { active, target, membersOpen, membersDesktop } = context;
  useEffect(() => {
    if (!target?.conversationId && active !== "Direct Messages") {
      previous.current = { active, target, membersOpen, membersDesktop };
    }
  }, [active, target, membersOpen, membersDesktop]);
  return () => previous.current;
}
