vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: vi.fn(async () => ({ linked: false })) }));
vi.mock("@/lib/social/dashboard-visibility.functions", () => ({ loadDashboardVisibility: vi.fn(async () => ({ group: true, radio: true, competition: true, highlights: true, community: true })), saveDashboardVisibility: vi.fn() }));
vi.mock("@/lib/social/radio.functions", () => ({
  listRadioStations: vi.fn(async () => []),
  saveRadioStation: vi.fn(),
}));
vi.mock("@/lib/auth/passwordless.functions", () => ({ createPasswordlessAccount: vi.fn(), completeSignupPicture: vi.fn() }));
vi.mock("@/lib/auth/identity.functions", () => ({ checkOwnUsername: vi.fn(async () => ({ available: true })) }));
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyPage, entrySchema, type SocialPage } from "@/lib/social/contracts";

const mocks = vi.hoisted(() => ({ load: vi.fn(), change: vi.fn(), profile: vi.fn() }));
vi.mock("@/components/chat/chat-theme-context", () => ({ useChatTheme: () => ({ theme: "boobubble_default_chat" }) }));
vi.mock("@/components/chat/chat-tools", () => ({ ProfileSettings: () => null }));
vi.mock("@/components/notifications/notification-settings", () => ({ NotificationSettings: () => null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat/profile-image.functions", () => ({
  uploadProfileImage: vi.fn(),
  clearProfileImage: vi.fn(),
  getMyProfileImages: vi.fn(async () => ({ ok: true, data: { avatar: null, cover: null } })),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: "11111111-1111-4111-8111-111111111111", revision: 1 }),
}));
vi.mock("@/lib/social/social.functions", () => ({
  getSocialPage: mocks.load,
  changeSocial: mocks.change,
}));
vi.mock("@/lib/social/competition-rewards.functions", () => ({
  configureCompetitionRewards: vi.fn(),
  finalizeCompetition: vi.fn(),
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }), saveChatProfile: mocks.profile }));
import { CommunityWorkspace } from "@/components/social/workspace";

const userId = "11111111-1111-4111-8111-111111111111";
const entryId = "22222222-2222-4222-8222-222222222222";
const commentId = "33333333-3333-4333-8333-333333333333";
const entry = entrySchema.parse({
  id: entryId,
  kind: "post",
  title: "A real contribution",
  body: "Post body",
  authorId: userId,
  authorName: "Member",
  createdAt: "2026-12-03T00:00:00Z",
  status: "published",
  category: "",
  language: "",
  communityId: null,
  likes: 1,
  comments: 1,
  votes: 0,
  liked: false,
  bookmarked: false,
  member: false,
  voted: false,
  startsAt: null,
  endsAt: null,
  winnerId: null,
  parentId: null,
  imagePath: null,
});
let page: SocialPage;
function open(section = "feed", entryId?: string, admin = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(["social", userId, 1, section, "", 0, "all", "all", admin], page);
  return render(
    <QueryClientProvider client={client}>
      <CommunityWorkspace section={section} admin={admin} {...(entryId ? { entryId } : {})} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  page = { ...emptyPage(), ready: true, entries: [entry] };
  mocks.load.mockImplementation(async () => page);
  mocks.change.mockResolvedValue({ ok: true });
});
afterEach(cleanup);
describe("social workflow acknowledgments", () => {
  it("keeps a failed post draft open with its service error and retries the same request", async () => {
    mocks.change
      .mockResolvedValueOnce({ ok: false, error: "Service unavailable" })
      .mockResolvedValueOnce({ ok: true });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "What's on your mind?" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Post text"), {
      target: { value: "My new post" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    await within(dialog).findByRole("alert");
    expect(within(dialog).getByLabelText("Post text")).toHaveValue("My new post");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Service unavailable");
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.change).toHaveBeenCalledTimes(2);
    expect(mocks.change.mock.calls[0]?.[0].data.requestId).toBe(
      mocks.change.mock.calls[1]?.[0].data.requestId,
    );
  });
  it("does not delete a post before confirmation", async () => {
    open();
    const trigger = await screen.findByRole("button", { name: "Content actions" });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(mocks.change).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(mocks.change).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: "delete", id: entryId }),
      }),
    );
  });
  it("canceling a reply does not submit a comment and successful comments clear the draft", async () => {
    page.comments = [
      {
        id: commentId,
        entryId,
        parentId: null,
        authorId: userId,
        authorName: "Member",
        body: "Earlier comment",
        createdAt: "2026-12-03T00:00:00Z",
      },
    ];
    open("feed", entryId);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Reply" }));
    fireEvent.change(within(dialog).getByLabelText("Comment"), { target: { value: "My reply" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel reply to Member" }));
    expect(mocks.change).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(within(dialog).getByLabelText("Comment")).toHaveValue(""));
    expect(mocks.change).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "comment", body: "My reply", id: entryId }),
    });
    expect(mocks.change.mock.calls[0]?.[0].data.parentId).toBeUndefined();
  });
  it("does not send an invalid XP adjustment", async () => {
    open("rewards", undefined, true);
    fireEvent.change(await screen.findByLabelText("Selected user ID"), {
      target: { value: "not-a-user" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Moderated an event" } });
    fireEvent.click(screen.getByRole("button", { name: "Record adjustment" }));
    expect(mocks.change).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
  it("never saves a post when the service is unavailable", async () => {
    page = emptyPage("Social features await database approval.");
    open();
    fireEvent.click(await screen.findByRole("button", { name: "What's on your mind?" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(mocks.change).not.toHaveBeenCalled();
  });
  it("keeps a failed profile edit and acknowledges only a successful save", async () => {
    page.profiles = [
      {
        id: userId,
        name: "Member",
        username: "member",
        bio: "",
        avatarUrl: null,
        gender: null,
        friendship: "none",
        xp: 0,
        trendingScore: 0,
      },
    ];
    mocks.profile
      .mockResolvedValueOnce({ ok: false, error: "Username unavailable" })
      .mockResolvedValueOnce({ ok: true });
    open("profile");
    fireEvent.change(await screen.findByLabelText("Display name"), {
      target: { value: "Updated member" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Username unavailable");
    expect(screen.getByLabelText("Display name")).toHaveValue("Updated member");
    expect(screen.queryByText("Profile saved.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByText("Profile saved.");
    expect(mocks.profile).toHaveBeenLastCalledWith({
      data: { displayName: "Updated member", username: "member", bio: "", gender: null },
    });
  });
  it("retains an XP adjustment on failure and clears it only after acknowledgment", async () => {
    mocks.change
      .mockResolvedValueOnce({ ok: false, error: "Service unavailable" })
      .mockResolvedValueOnce({ ok: true });
    open("rewards", undefined, true);
    fireEvent.change(await screen.findByLabelText("Selected user ID"), {
      target: { value: userId },
    });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Moderated an event" } });
    fireEvent.click(screen.getByRole("button", { name: "Record adjustment" }));
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
    expect(screen.getByLabelText("Amount")).toHaveValue(25);
    fireEvent.click(screen.getByRole("button", { name: "Record adjustment" }));
    await waitFor(() => expect(screen.getByLabelText("Amount")).toHaveValue(0));
    expect(screen.getByLabelText("Reason")).toHaveValue("");
    expect(mocks.change.mock.calls[0]?.[0].data.amount).toBe(25);
    expect(mocks.change.mock.calls[0]?.[0].data.requestId).toBe(
      mocks.change.mock.calls[1]?.[0].data.requestId,
    );
  });
  it("shows stored XP, the established level and next threshold on My Profile", async () => {
    page.profiles = [{ id: userId, name: "Member", username: "member", bio: null, avatarUrl: null, gender: null, friendship: "none", xp: 5250, trendingScore: 0 }];
    open("profile");
    expect(await screen.findByText("Level 5 · 5,250 XP")).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "XP progress toward next level" })).toHaveAttribute("aria-valuenow", "10");
    expect(screen.getByText("2,250 XP to Level 6 · next level at 7,500 XP")).toBeVisible();
  });
  it("shows zero XP and an accurate signed transaction history without summing only one page", async () => {
    page.xp = 0;
    page.transactions = [{ id: commentId, userId, amount: -25, currency: "xp", reason: "Correction", createdAt: "2026-12-03T00:00:00Z" }];
    open("wallet");
    expect(await screen.findByText("Level 1")).toBeVisible();
    expect(screen.getByText("0 XP")).toBeVisible();
    expect(screen.getByText("Correction")).toBeVisible();
    expect(screen.queryByText("No XP activity yet")).toBeNull();
  });
});
