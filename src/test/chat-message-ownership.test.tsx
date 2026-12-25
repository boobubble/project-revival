vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: vi.fn(async () => ({ linked: false })) }));
vi.mock("@/lib/social/dashboard-visibility.functions", () => ({ loadDashboardVisibility: vi.fn(async () => ({ group: true, radio: true, competition: true, highlights: true, community: true })), saveDashboardVisibility: vi.fn() }));
vi.mock("@/lib/auth/passwordless.functions", () => ({ createPasswordlessAccount: vi.fn() }));
import { cleanup, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ChatMe, ChatMessage } from "@/lib/chat/chat.functions";
const state = vi.hoisted(() => ({ me: { kind: "none" } as ChatMe, messages: [] as ChatMessage[] }));
vi.mock("@/components/chat/chat-context", () => ({ useChat: () => ({ ...state, meLoaded: true, target: { roomId: "room", conversationId: "dm" }, receipts: [], sendMessage: vi.fn(), toggleReaction: vi.fn() }) }));
vi.mock("@/components/chat/chat-theme-context", () => ({ useChatTheme: () => ({ theme: "boobubble_default_chat" }) }));
vi.mock("@/components/chat/chat-tools", () => ({ MessageActions: () => <button>Message actions</button>, ProfileSettings: () => null }));
vi.mock("@/components/social/member-xp", () => ({ MemberXp: () => null, useMemberXp: () => ({}) }));
vi.mock("@/lib/auth/identity.functions", () => ({ checkUsername: vi.fn(), signInUsername: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }), discardChatAttachment: vi.fn(), getChatAttachmentAvailability: vi.fn(), uploadChatAttachment: vi.fn() }));
vi.mock("@/components/chat/social-login-buttons", () => ({ SocialLoginButtons: () => null }));
vi.mock("@/components/chat/message-attachment", () => ({ MessageAttachment: () => null }));
import { ChatFeed } from "@/components/chat/chat-parts";
const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
beforeAll(() => Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() }));
afterAll(() => { if (originalScroll) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScroll); else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView"); });
afterEach(cleanup);
const message = (id: string, senderUserId: string | null, senderGuestId: string | null): ChatMessage => ({ id, seq: 1, senderUserId, senderGuestId, senderName: "Same display name", senderAvatarUrl: null, body: id, kind: "text", replyToId: null, createdAt: "2026-12-18T06:00:00Z", editedAt: null, deletedAt: null, clientMessageId: id, reactions: [] });
describe("message ownership uses the current identity, never display names", () => {
  for (const showDms of [false, true]) {
    it(`marks registered messages by user ID (${showDms ? "DM" : "room"})`, () => {
      state.me = { kind: "user", id: "current", name: "Same display name" };
      state.messages = [message("outgoing", "current", null), message("incoming", "other", null), message("guest", null, "current")];
      render(<ChatFeed showDms={showDms} />);
      expect(screen.getByText("outgoing").closest(".yaarzo-message-row")).toHaveAttribute("data-chat-message-own", "true");
      for (const text of ["incoming", "guest"]) expect(screen.getByText(text).closest(".yaarzo-message-row")).toHaveAttribute("data-chat-message-own", "false");
      expect(screen.getAllByText("Same display name")).toHaveLength(3);
      if (!showDms) {
        const outgoingRow = screen.getByText("outgoing").closest(".yaarzo-message-row");
        expect(outgoingRow?.children[0]).toHaveClass("chat-avatar");
        expect(outgoingRow?.children[1]).toHaveClass("chat-message-copy");
      }
    });
  }
  it("marks guest messages by guest/session ID without confusing registered IDs", () => {
    state.me = { kind: "guest", id: "current", name: "Same display name" };
    state.messages = [message("outgoing", null, "current"), message("incoming", null, "other"), message("registered", "current", null)];
    render(<ChatFeed />);
    expect(screen.getByText("outgoing").closest(".yaarzo-message-row")).toHaveAttribute("data-chat-message-own", "true");
    for (const text of ["incoming", "registered"]) expect(screen.getByText(text).closest(".yaarzo-message-row")).toHaveAttribute("data-chat-message-own", "false");
  });
});

it("renders authorized join events distinctly without avatars or user message actions", () => {
 state.me = { kind: "user", id: "current", name: "Alice" };
 state.messages = [{ ...message("join", null, null), body: "Alice joined the lobby.", kind: "system" }];
 const view = render(<ChatFeed />);
 expect(screen.getByText("Alice joined the lobby.")).toBeInTheDocument();
 expect(view.container.querySelector("[data-chat-system-event]")).not.toBeNull();
 expect(view.container.querySelector(".yaarzo-message-row")).toBeNull();
 expect(screen.queryByRole("button", { name: "Message actions" })).not.toBeInTheDocument();
});
