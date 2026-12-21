import { describe, expect, it } from "vitest";
import {
  actionSchema,
  canPerformAction,
  competitionProgressSchema,
  type SocialEntry,
} from "@/lib/social/contracts";
import {
  competitionStatus,
  featuredCompetition,
  filterCompetitions,
  levelFromXp,
  levelStart,
  missionRows,
  rankOf,
  rewardLabel,
  sortCompetitions,
} from "@/lib/social/competitions";

const now = Date.parse("2026-12-08T00:00:00Z");
const day = 86400000;
const iso = (offset: number) => new Date(now + offset).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
function comp(n: number, over: Partial<SocialEntry> = {}): SocialEntry {
  return {
    id: id(n),
    kind: "competition",
    title: `Contest ${n}`,
    body: "Write something",
    authorId: id(9),
    authorName: "Admin",
    createdAt: iso(-n * day),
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
    startsAt: iso(-day),
    endsAt: iso(day),
    winnerId: null,
    parentId: null,
    imagePath: null,
    backgroundId: null,
    owned: false,
    ...over,
  };
}
const live = comp(1, { title: "Shayari Showdown", endsAt: iso(3 * day) });
const soon = comp(2, { endsAt: iso(day), category: "short story" });
const upcoming = comp(3, { startsAt: iso(2 * day), endsAt: iso(5 * day) });
const ended = comp(4, { endsAt: iso(-1) });
const settled = comp(5, { status: "closed", winnerId: id(8) });
const draft = comp(6, { status: "draft" });
const all = [live, soon, upcoming, ended, settled, draft];
const progress = competitionProgressSchema.parse({
  participated: [id(1)],
  participations: 1,
  wins: 0,
  streak: 1,
  bestStreak: 2,
  badges: [{ badge: "first-entry", earnedAt: iso(0) }],
  missions: { entry: true, threeEntries: 1, likes10: false, firstWin: false },
  settings: [
    {
      competitionId: id(3),
      entryType: "text",
      resultMode: "votes",
      rules: "",
      maxParticipants: null,
      winnerCount: 3,
      entryXp: 250,
      firstXp: 5000,
      secondXp: 3000,
      thirdXp: 2000,
      likesMissionXp: 300,
      featured: true,
      participants: 4,
    },
  ],
  results: [],
});

describe("competition listing and filters", () => {
  it("derives status from dates and settlement", () => {
    expect(all.map((e) => competitionStatus(e, now))).toEqual([
      "live",
      "live",
      "upcoming",
      "completed",
      "completed",
      "draft",
    ]);
  });
  it("filters live, upcoming, completed and hides drafts from All", () => {
    expect(filterCompetitions(all, "live", "", now).map((e) => e.id)).toEqual([id(1), id(2)]);
    expect(filterCompetitions(all, "upcoming", "", now).map((e) => e.id)).toEqual([id(3)]);
    expect(filterCompetitions(all, "completed", "", now).map((e) => e.id)).toEqual([id(4), id(5)]);
    expect(filterCompetitions(all, "all", "", now)).toHaveLength(5);
  });
  it("My Participations only lists server-confirmed entries", () => {
    expect(filterCompetitions(all, "mine", "", now)).toHaveLength(0);
    expect(filterCompetitions(all, "mine", "", now, new Set([id(1)])).map((e) => e.id)).toEqual([
      id(1),
    ]);
  });
  it("searches title, description and category", () => {
    expect(filterCompetitions(all, "all", "showdown", now).map((e) => e.id)).toEqual([id(1)]);
    expect(filterCompetitions(all, "all", "STORY", now).map((e) => e.id)).toEqual([id(2)]);
  });
  it("sorts by closing time and features the soonest live one unless an admin featured another", () => {
    expect(sortCompetitions([live, soon], "ending")[0]?.id).toBe(id(2));
    expect(featuredCompetition(all, now)?.id).toBe(id(2));
    expect(featuredCompetition(all, now, new Set([id(3)]))?.id).toBe(id(3));
    expect(featuredCompetition([ended, settled], now)).toBeUndefined();
  });
});

describe("proposal 08 progress contract", () => {
  const withSetting = (patch: Record<string, unknown>) =>
    competitionProgressSchema.safeParse({
      ...progress,
      settings: [{ ...progress.settings[0], ...patch }],
    }).success;
  it("accepts only the entry types and result modes the service enforces", () => {
    expect(withSetting({ entryType: "poetry", resultMode: "manual" })).toBe(true);
    for (const entryType of ["image", "audio", "poem"]) expect(withSetting({ entryType })).toBe(false);
    expect(withSetting({ resultMode: "judges" })).toBe(false);
  });
  it("rejects a badge the service cannot verify", () => {
    const parsed = competitionProgressSchema.safeParse({
      ...progress,
      badges: [{ badge: "storyteller", earnedAt: iso(0) }],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("levels, rank, missions and rewards", () => {
  it("levels progress on the XP curve", () => {
    expect([1, 2, 3, 4, 5].map(levelStart)).toEqual([0, 500, 1500, 3000, 5000]);
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(499).level).toBe(1);
    expect(levelFromXp(500).level).toBe(2);
    expect(levelFromXp(5250)).toMatchObject({ level: 5, next: 7500, progress: 0.1 });
    expect(levelFromXp(-50).xp).toBe(0);
  });
  it("ranks from the server-ordered leaderboard and reports outside-the-page as null", () => {
    const board = [id(1), id(2)].map((v) => ({
      id: v,
      name: "x",
      username: null,
      bio: null,
      avatarUrl: null,
      gender: null,
      friendship: "none" as const,
      xp: 1,
      trendingScore: 0,
    }));
    expect(rankOf(board, id(2))).toBe(2);
    expect(rankOf(board, id(7))).toBeNull();
  });
  it("missions are all pending without server progress and follow it when present", () => {
    expect(missionRows(null).every((m) => !m.done)).toBe(true);
    const rows = missionRows(progress);
    expect(rows.map((m) => m.done)).toEqual([true, false, false, false]);
    expect(rows[1]?.detail).toBe("1/3");
  });
  it("reward text never invents an amount", () => {
    expect(rewardLabel(live, null)).toBe("Reputation");
    expect(rewardLabel(comp(7, { reward: 400 }), null)).toBe("400 XP");
    expect(rewardLabel(upcoming, progress)).toBe("Up to 5,000 XP");
  });
  it("rejects unknown badges in server progress", () => {
    expect(
      competitionProgressSchema.safeParse({
        ...progress,
        badges: [{ badge: "gold-wallet", earnedAt: iso(0) }],
      }).success,
    ).toBe(false);
  });
});

describe("participation and admin contracts", () => {
  const requestId = id(1);
  it("requires submission text and a competition", () => {
    expect(actionSchema.safeParse({ action: "submit", id: id(1), requestId }).success).toBe(false);
    expect(actionSchema.safeParse({ action: "submit", body: "My entry", requestId }).success).toBe(
      false,
    );
    expect(
      actionSchema.safeParse({ action: "submit", id: id(1), body: "My entry", requestId }).success,
    ).toBe(true);
  });
  it("never accepts an XP amount or winner from the client on a submission", () => {
    expect(
      actionSchema.safeParse({ action: "submit", id: id(1), body: "x", requestId, xp: 5000 })
        .success,
    ).toBe(false);
    expect(
      actionSchema.safeParse({ action: "submit", id: id(1), body: "x", requestId, winnerId: id(2) })
        .success,
    ).toBe(false);
  });
  it("keeps result calculation, publishing and closing admin-only", () => {
    for (const a of ["calculate-results", "publish", "close", "adjust-xp"] as const) {
      expect(canPerformAction(a, false)).toBe(false);
      expect(canPerformAction(a, true)).toBe(true);
    }
  });
  it("competitions need opening and closing times in order", () => {
    const base = { action: "create", kind: "competition", body: "Rules", requestId } as const;
    expect(actionSchema.safeParse(base).success).toBe(false);
    expect(actionSchema.safeParse({ ...base, startsAt: iso(day), endsAt: iso(0) }).success).toBe(
      false,
    );
    expect(actionSchema.safeParse({ ...base, startsAt: iso(0), endsAt: iso(day) }).success).toBe(
      true,
    );
  });
});
