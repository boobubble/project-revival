import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyPage,
  entrySchema,
  type CompetitionProgress,
  type SocialEntry,
} from "@/lib/social/contracts";

const mocks = vi.hoisted(() => ({
  progress: vi.fn(),
  load: vi.fn(),
  configure: vi.fn(),
  finalize: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/social.functions", () => ({
  getCompetitionProgress: mocks.progress,
  getSocialPage: mocks.load,
}));
vi.mock("@/lib/social/competition-rewards.functions", () => ({
  configureCompetitionRewards: mocks.configure,
  finalizeCompetition: mocks.finalize,
}));
import { CompetitionRewardsAdmin } from "@/components/social/competition-rewards-admin";

const userId = "11111111-1111-4111-8111-111111111111";
const competitionId = "22222222-2222-4222-8222-222222222222";
const firstId = "33333333-3333-4333-8333-333333333333";
const secondId = "44444444-4444-4444-8444-444444444444";
const competition = entrySchema.parse({
  id: competitionId,
  kind: "competition",
  title: "Shayari Showdown",
  body: "Competition rules",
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
  startsAt: "2026-12-01T00:00:00Z",
  endsAt: "2026-12-02T00:00:00Z",
  winnerId: null,
  reward: 0,
  parentId: null,
  imagePath: null,
  owned: true,
});
const submission = (
  id: string,
  authorId: string,
  authorName: string,
  body: string,
  status: "published" | "draft" = "published",
): SocialEntry =>
  entrySchema.parse({
    ...competition,
    id,
    kind: "post",
    title: "Competition submission",
    body,
    authorId,
    authorName,
    parentId: competitionId,
    status,
  });

function progress(settings: CompetitionProgress["settings"]): CompetitionProgress {
  return {
    participated: [],
    participations: 0,
    wins: 0,
    streak: 0,
    bestStreak: 0,
    badges: [],
    missions: { entry: false, threeEntries: 0, likes10: false, firstWin: false },
    settings,
    results: [],
  };
}
const storedSettings: CompetitionProgress["settings"][number] = {
  competitionId,
  entryType: "text",
  resultMode: "manual",
  rules: "Original writing",
  maxParticipants: 10,
  winnerCount: 2,
  entryXp: 250,
  firstXp: 5000,
  secondXp: 3000,
  thirdXp: 2000,
  likesMissionXp: 300,
  featured: false,
  participants: 2,
};

function open(value: CompetitionProgress | null) {
  mocks.progress.mockResolvedValue(value);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CompetitionRewardsAdmin entries={[competition]} userId={userId} revision={1} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: () => {},
  });
  mocks.configure.mockResolvedValue({ ok: true, data: { saved: true } });
  mocks.finalize.mockResolvedValue({ ok: true, data: { saved: true, places: 2 } });
  mocks.load.mockResolvedValue({
    ...emptyPage(),
    ready: true,
    entries: [
      competition,
      submission(firstId, userId, "Alice", "First verse"),
      submission(secondId, secondId, "Bob", "Second verse"),
      submission("55555555-5555-4555-8555-555555555555", secondId, "Bob", "Withdrawn", "draft"),
    ],
  });
});
afterEach(cleanup);

describe("competition XP administration", () => {
  it("keeps reward writes unavailable while Proposal 08 is absent", async () => {
    open(null);
    expect(await screen.findByText(/Reward controls unlock after Proposal 08/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Reward settings" })).toBeNull();
    expect(mocks.configure).not.toHaveBeenCalled();
  });

  it("saves the documented defaults as a new server-stored configuration", async () => {
    open(progress([]));
    fireEvent.click(await screen.findByRole("button", { name: "Reward settings" }));
    expect(await screen.findByText(/Unconfigured competitions award no XP/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save reward settings" }));
    await waitFor(() =>
      expect(mocks.configure).toHaveBeenCalledWith({
        data: {
          competitionId,
          settings: expect.objectContaining({
            entryXp: 250,
            firstXp: 5000,
            secondXp: 3000,
            thirdXp: 2000,
            likesMissionXp: 300,
          }),
        },
      }),
    );
    expect(await screen.findByText(/Reward settings saved/)).toBeVisible();
  });

  it("retains the stored values and draft after a failed save", async () => {
    mocks.configure.mockResolvedValue({ ok: false, error: "Settings are locked." });
    open(progress([storedSettings]));
    fireEvent.click(await screen.findByRole("button", { name: "Reward settings" }));
    expect(await screen.findByLabelText("Eligible entry XP")).toHaveValue(250);
    fireEvent.click(screen.getByRole("button", { name: "Save reward settings" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Settings are locked.");
    expect(screen.getByLabelText("Eligible entry XP")).toHaveValue(250);
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("uses published entry UUIDs, rejects duplicate places, and acknowledges finalization once", async () => {
    open(progress([storedSettings]));
    fireEvent.click(await screen.findByRole("button", { name: "Choose winners" }));
    const firstTrigger = await screen.findByRole("combobox", { name: "Place 1" });
    fireEvent.keyDown(firstTrigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: /Alice · First verse/ }));
    const secondTrigger = screen.getByRole("combobox", { name: "Place 2" });
    fireEvent.keyDown(secondTrigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: /Alice · First verse/ }));
    fireEvent.click(screen.getByRole("button", { name: "Finalize results and award XP" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("different entry");
    expect(mocks.finalize).not.toHaveBeenCalled();

    const updatedSecondTrigger = await screen.findByRole("combobox", { name: "Place 2" });
    fireEvent.keyDown(updatedSecondTrigger, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: /Bob · Second verse/ }));
    fireEvent.click(screen.getByRole("button", { name: "Finalize results and award XP" }));
    await waitFor(() => expect(mocks.finalize).toHaveBeenCalledTimes(1));
    expect(mocks.finalize).toHaveBeenCalledWith({
      data: { competitionId, first: firstId, second: secondId, third: null },
    });
    expect(await screen.findByText(/Results finalized for 2 places/)).toBeVisible();
  });
});
