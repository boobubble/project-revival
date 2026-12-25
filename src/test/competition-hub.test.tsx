vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: vi.fn(async () => ({ linked: false })) }));
vi.mock("@/lib/social/dashboard-visibility.functions", () => ({ loadDashboardVisibility: vi.fn(async () => ({ group: true, radio: true, competition: true, highlights: true, community: true })), saveDashboardVisibility: vi.fn() }));
vi.mock("@/lib/social/radio.functions", () => ({
  listRadioStations: vi.fn(async () => []),
  saveRadioStation: vi.fn(),
}));
vi.mock("@/lib/auth/passwordless.functions", () => ({ createPasswordlessAccount: vi.fn(), completeSignupPicture: vi.fn() }));
vi.mock("@/lib/auth/identity.functions", () => ({ checkOwnUsername: vi.fn(async () => ({ available: true })) }));
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyPage, entrySchema, type CompetitionProgress } from "@/lib/social/contracts";

const mocks = vi.hoisted(() => ({ load: vi.fn(), change: vi.fn(), progress: vi.fn() }));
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
}));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: "11111111-1111-4111-8111-111111111111", revision: 1 }),
}));
vi.mock("@/lib/social/social.functions", () => ({
  getSocialPage: mocks.load,
  changeSocial: mocks.change,
  getCompetitionProgress: mocks.progress,
}));
vi.mock("@/lib/social/competition-rewards.functions", () => ({
  configureCompetitionRewards: vi.fn(),
  finalizeCompetition: vi.fn(),
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }), saveChatProfile: vi.fn() }));
import { CommunityWorkspace } from "@/components/social/workspace";

const userId = "11111111-1111-4111-8111-111111111111";
const liveId = "22222222-2222-4222-8222-222222222222";
const doneId = "33333333-3333-4333-8333-333333333333";
const base = {
  kind: "competition",
  body: "Share your best original shayari",
  authorId: userId,
  authorName: "Admin",
  createdAt: "2026-12-01T00:00:00Z",
  status: "published",
  category: "poetry",
  language: "",
  communityId: null,
  likes: 0,
  comments: 0,
  votes: 0,
  liked: false,
  bookmarked: false,
  member: false,
  voted: false,
  winnerId: null,
  parentId: null,
  imagePath: null,
};
const entries = [
  entrySchema.parse({
    ...base,
    id: liveId,
    title: "Shayari Showdown",
    startsAt: new Date(Date.now() - 86400000).toISOString(),
    endsAt: new Date(Date.now() + 3 * 86400000).toISOString(),
  }),
  entrySchema.parse({
    ...base,
    id: doneId,
    title: "Old Story Cup",
    startsAt: "2026-01-01T00:00:00Z",
    endsAt: "2026-01-05T00:00:00Z",
  }),
];
function open(progress: CompetitionProgress | null) {
  mocks.progress.mockResolvedValue(progress);
  mocks.load.mockImplementation(async ({ data }: { data: { section: string } }) =>
    data.section === "leaderboard"
      ? {
          ...emptyPage(),
          ready: true,
          profiles: [
            {
              id: userId,
              name: "Member",
              username: null,
              bio: null,
              avatarUrl: null,
              gender: null,
              friendship: "none",
              xp: 750,
              trendingScore: 0,
            },
          ],
        }
      : { ...emptyPage(), ready: true, xp: 750, entries },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CommunityWorkspace section="competitions" admin={false} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Competitions hub", () => {
  it("shows real XP, level and rank, and keeps unapproved progress locked instead of invented", async () => {
    open(null);
    expect(await screen.findByRole("heading", { name: "Competitions" })).toBeTruthy();
    expect(await screen.findByText("Level 2 Competitor")).toBeTruthy();
    expect(await screen.findByText("#1")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Your Badges (0)" })).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "My Participations" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: "Create Competition" })).toBeNull();
    expect(
      within(screen.getByLabelText("Featured competition")).getByText("Shayari Showdown"),
    ).toBeTruthy();
  });
  it("filters and searches the list", async () => {
    open(null);
    fireEvent.click(await screen.findByRole("button", { name: "Completed" }));
    expect(screen.getByRole("button", { name: "View Result" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Participate" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All Competitions" }));
    fireEvent.change(screen.getByLabelText("Search competitions"), { target: { value: "zzz" } });
    expect(screen.getByText("No competitions match this view yet.")).toBeTruthy();
  });
  it("uses verified progress once the service returns it", async () => {
    open({
      participated: [liveId],
      participations: 1,
      wins: 0,
      streak: 2,
      bestStreak: 2,
      badges: [{ badge: "first-entry", earnedAt: "2026-12-07T00:00:00Z" }],
      missions: { entry: true, threeEntries: 1, likes10: false, firstWin: false },
      settings: [],
      results: [],
    });
    expect(await screen.findByRole("heading", { name: "Your Badges (1)" })).toBeTruthy();
    expect(screen.getByText("2 days")).toBeTruthy();
    expect(screen.getByText(", earned").closest("li")?.textContent).toContain("First Entry");
    fireEvent.click(screen.getByRole("button", { name: "My Participations" }));
    expect(screen.getAllByText("Entered").length).toBe(1);
    expect(screen.queryByText("Old Story Cup")).toBeNull();
  });
});
