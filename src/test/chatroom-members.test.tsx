import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    me: { kind: "user", id: "current-user", name: "Aman" },
    target: { roomId: "india", conversationId: null, title: "India Chat" },
    presence: [] as Record<string, unknown>[],
  },
}));

vi.mock("@/components/chat/chat-context", () => ({ useChat: () => state }));
vi.mock("@/components/social/member-xp", () => ({ MemberXp: () => null, useMemberXp: () => ({ data: { "sara-user": 5250 } }) }));
vi.mock("@/components/chat/chat-tools", () => ({
  MessageActions: () => null,
  ProfileSettings: () => null,
}));

import { MembersList } from "@/components/chat/chat-parts";

afterEach(() => cleanup());

beforeEach(() => {
  state.me = { kind: "user", id: "current-user", name: "Aman" };
  state.target = { roomId: "india", conversationId: null, title: "India Chat" };
  state.presence = [
    {
      key: "sara-user",
      userId: "sara-user",
      name: "Sara",
      avatarUrl: "https://example.test/sara.png",
      gender: null,
      status: "online",
      isGuest: false,
    },
    {
      key: "guest-rahul",
      userId: null,
      name: "Rahul",
      avatarUrl: null,
      gender: null,
      status: "online",
      isGuest: true,
    },
  ];
});

describe("chatroom member panel", () => {
  it("shows real presence, filters members, and opens the selected member", () => {
    const onSelectMember = vi.fn();
    const view = render(<MembersList onOpenDm={vi.fn()} onSelectMember={onSelectMember} />);

    expect(view.container.querySelectorAll("button.chat-member-select")).toHaveLength(2);
    expect(screen.getByText("Lv 5")).toBeInTheDocument();
    expect(view.container.querySelector("img")).toHaveAttribute("src", "https://example.test/sara.png");

    const selectedRow = view.container.querySelector("button.chat-member-select");
    expect(selectedRow).not.toBeNull();
    fireEvent.click(selectedRow!);
    expect(onSelectMember).toHaveBeenCalledWith({ ...state.presence[0], xp: 5250, level: 5, tier: "online" });

    fireEvent.change(screen.getByRole("textbox", { name: "Search room members" }), {
      target: { value: "Rahul" },
    });
    expect(screen.getByText("Rahul")).toBeInTheDocument();
    expect(screen.queryByText("Sara")).not.toBeInTheDocument();
  });

  it("keeps direct-message roster rows unselectable", () => {
    const onOpenDm = vi.fn();
    render(<MembersList onOpenDm={onOpenDm} />);

    expect(screen.getByText("Sara")).toBeInTheDocument();
    expect(screen.getByText("Rahul")).toBeInTheDocument();
    expect(document.querySelector("button.chat-member-select")).toBeNull();
    expect(screen.getByRole("button", { name: "Message Sara" })).toBeInTheDocument();
  });
});
