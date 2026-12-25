import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    me: { kind: "user", id: "alice", name: "Alice" },
    meLoaded: true,
    target: { roomId: "room", conversationId: null, title: "Room" },
    messages: [] as Record<string, unknown>[],
    receipts: [],
    hasOlder: false,
  },
}));

vi.mock("@/components/social/member-xp", () => ({ MemberXp: () => null, useMemberXp: () => ({ data: undefined }) }));
vi.mock("@/components/chat/chat-context", () => ({ useChat: () => state }));
vi.mock("@/components/chat/chat-tools", () => ({
  MessageActions: () => null,
  ProfileSettings: () => null,
}));
import { ChatFeed } from "@/components/chat/chat-parts";

afterEach(() => cleanup());

describe("chat feed lifecycle", () => {
  it("does not treat promise-returning browser scrolling as effect cleanup", () => {
    const scroll = vi.fn(() => Promise.resolve());
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scroll,
    });
    const message = (id: string) => ({
      id,
      seq: Number(id),
      senderUserId: "alice",
      senderGuestId: null,
      senderName: "Alice",
      body: "hello",
      createdAt: "2026-12-02T04:00:00Z",
      reactions: [],
      clientMessageId: id,
    });
    state.messages = [message("1")];
    const view = render(<ChatFeed />);
    state.messages = [message("1"), message("2")];
    expect(() => view.rerender(<ChatFeed />)).not.toThrow();
    expect(() => view.unmount()).not.toThrow();
    expect(scroll).toHaveBeenCalledTimes(2);
  });
});
