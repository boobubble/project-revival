import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SocialProfile } from "@/lib/social/contracts";
const state = vi.hoisted(() => ({ tab: "account", navigate: vi.fn(), registered: true }));
vi.mock("@tanstack/react-router", () => ({
  useSearch: () => ({ tab: state.tab }),
  useNavigate: () => state.navigate,
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: {
    to: string;
    params?: { section: string };
    search?: Record<string, string>;
    children: React.ReactNode;
  }) => (
    <a
      href={`${to.replace("$section", params?.section ?? "")}?${new URLSearchParams(search)}`}
      {...props}
    >
      {children}
    </a>
  ),
}));
vi.mock("@/components/chat/chat-theme-context", () => ({
  useChatTheme: () => ({ theme: "gta_city_nights" }),
}));
vi.mock("@/components/chat/chat-context", () => ({
  useOptionalChat: () => ({ me: { kind: state.registered ? "user" : "guest" }, presence: [] }),
}));
vi.mock("@/components/chat/chat-tools", () => ({
  ProfileSettings: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Profile & chat settings" /> : null,
}));
import { ProfileHub } from "@/components/social/profile-hub";
const profile: SocialProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Actual member",
  username: "actual_member",
  bio: "My stored bio",
  avatarUrl: null,
  gender: null,
  friendship: "none",
  xp: 5250,
  trendingScore: 0,
};
const form = (
  <form>
    <label htmlFor="profile-name">Display name</label>
    <input id="profile-name" />
    <label htmlFor="profile-username">Username</label>
    <input id="profile-username" />
    <label htmlFor="profile-bio">Bio</label>
    <textarea id="profile-bio" />
  </form>
);
function open(stats = {}) {
  return render(
    <ProfileHub profile={profile} stats={stats}>
      {form}
    </ProfileHub>,
  );
}
beforeEach(() => {
  state.tab = "account";
  state.registered = true;
  vi.clearAllMocks();
});
afterEach(cleanup);
describe("profile-centric account hub", () => {
  it("uses supplied identity and XP without inventing unavailable statistics", () => {
    open();
    expect(screen.getByRole("heading", { name: "Actual member" })).toBeVisible();
    expect(screen.getByText("@actual_member")).toBeVisible();
    expect(screen.getByText("Level 5 · 5,250 XP")).toBeVisible();
    expect(screen.queryByText("Friends", { exact: true })).toBeNull();
    expect(screen.queryByText(/Online now/)).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: /Wallet|Edit Email|Edit Mood|Edit Relationship|Change Password/,
      }),
    ).toBeNull();
  });
  it.each([
    ["Edit Profile Information", "Display name"],
    ["Edit Username", "Username"],
    ["Edit About Me", "Bio"],
  ])("%s focuses its existing editor", (action, field) => {
    open();
    fireEvent.click(screen.getByRole("button", { name: action }));
    expect(screen.getByLabelText(field)).toHaveFocus();
  });
  it("keeps every personal destination in More and opens existing settings", () => {
    state.tab = "more";
    open();
    for (const [label, path] of [
      ["XP & Activity", "/social/wallet?"],
      ["Communities", "/social/communities?"],
      ["Friend Requests", "/social/friend-requests?"],
      ["Notifications", "/social/notifications?"],
      ["Direct Messages", "/chatroom?view=messages"],
    ] as const)
      expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", path);
    fireEvent.click(screen.getByRole("button", { name: "Settings & Account" }));
    expect(screen.getByRole("dialog", { name: "Profile & chat settings" })).toBeVisible();
    expect(screen.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
  });
  it("withholds account settings from guests", () => {
    state.tab = "more";
    state.registered = false;
    open();
    expect(screen.queryByRole("button", { name: "Settings & Account" })).toBeNull();
  });
  it("returns from More before focusing Edit Profile", () => {
    state.tab = "more";
    const view = open();
    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    expect(state.navigate).toHaveBeenCalledWith(
      expect.objectContaining({ search: { tab: "account" } }),
    );
    state.tab = "account";
    view.rerender(
      <ProfileHub profile={profile} stats={{}}>
        {form}
      </ProfileHub>,
    );
    expect(screen.getByLabelText("Display name")).toHaveFocus();
  });
});
