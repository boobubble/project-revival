import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  configureCompetitionRewards,
  finalizeCompetition,
} from "@/lib/social/competition-rewards.server";
import {
  DEFAULT_COMPETITION_REWARDS,
  competitionRewardSettingsSchema,
  finalizeCompetitionSchema,
} from "@/lib/social/competition-rewards";
import { loadCompetitionProgress } from "@/lib/social/social.server";

const competitionId = "10000000-0000-4000-8000-000000000001";
const first = "20000000-0000-4000-8000-000000000001";
const second = "20000000-0000-4000-8000-000000000002";
const asClient = (value: unknown) => value as SupabaseClient<Database>;

function authorizedRpc(result: unknown) {
  return vi
    .fn()
    .mockImplementation((name: string) =>
      Promise.resolve(
        name === "current_user_has_role"
          ? { data: true, error: null }
          : { data: result, error: null },
      ),
    );
}

describe("Proposal 08 application boundary", () => {
  it("requires platform administration before configuring rewards", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(
      configureCompetitionRewards(asClient({ rpc }), {
        competitionId,
        settings: DEFAULT_COMPETITION_REWARDS,
      }),
    ).rejects.toThrow("Administrator");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("current_user_has_role", { _role: "admin" });
  });

  it("sends only validated settings to the reviewed configure RPC", async () => {
    const rpc = authorizedRpc({ saved: true });
    const result = await configureCompetitionRewards(asClient({ rpc }), {
      competitionId,
      settings: DEFAULT_COMPETITION_REWARDS,
    });
    expect(result).toEqual({ ok: true, data: { saved: true } });
    expect(rpc).toHaveBeenCalledWith("social_competition_configure", {
      _competition: competitionId,
      _settings: DEFAULT_COMPETITION_REWARDS,
    });
  });

  it("does not acknowledge malformed configuration responses", async () => {
    const rpc = authorizedRpc({ saved: false });
    await expect(
      configureCompetitionRewards(asClient({ rpc }), {
        competitionId,
        settings: DEFAULT_COMPETITION_REWARDS,
      }),
    ).rejects.toThrow();
  });

  it("reports a missing Proposal 08 contract without claiming a save", async () => {
    const rpc = vi
      .fn()
      .mockImplementation((name: string) =>
        Promise.resolve(
          name === "current_user_has_role"
            ? { data: true, error: null }
            : { data: null, error: { code: "PGRST202", message: "missing" } },
        ),
      );
    const result = await configureCompetitionRewards(asClient({ rpc }), {
      competitionId,
      settings: DEFAULT_COMPETITION_REWARDS,
    });
    expect(result.ok).toBe(false);
  });

  it("requires administration before finalizing and maps exact entry UUIDs to places", async () => {
    const denied = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(
      finalizeCompetition(asClient({ rpc: denied }), {
        competitionId,
        first,
        second,
        third: null,
      }),
    ).rejects.toThrow("Administrator");
    expect(denied).toHaveBeenCalledTimes(1);

    const rpc = authorizedRpc({ saved: true, places: 2 });
    const result = await finalizeCompetition(asClient({ rpc }), {
      competitionId,
      first,
      second,
      third: null,
    });
    expect(result).toEqual({ ok: true, data: { saved: true, places: 2 } });
    expect(rpc).toHaveBeenCalledWith("social_competition_finalize", {
      _competition: competitionId,
      _first: first,
      _second: second,
      _third: null,
    });
  });

  it("does not acknowledge a failed or duplicate finalization", async () => {
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const rpc = vi
      .fn()
      .mockImplementation((name: string) =>
        Promise.resolve(
          name === "current_user_has_role"
            ? { data: true, error: null }
            : { data: null, error: { code: "23505", message: "duplicate key" } },
        ),
      );
    try {
      await expect(
        finalizeCompetition(asClient({ rpc }), {
          competitionId,
          first,
          second,
          third: null,
        }),
      ).rejects.toThrow("Results were not finalized");
    } finally {
      diagnostic.mockRestore();
    }
  });

  it("retains the stored ten-like mission XP in the validated progress DTO", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        participated: [],
        participations: 0,
        wins: 0,
        streak: 0,
        bestStreak: 0,
        badges: [],
        missions: { entry: false, threeEntries: 0, likes10: false, firstWin: false },
        settings: [
          {
            competitionId,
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
            featured: false,
            participants: 0,
          },
        ],
        results: [],
      },
      error: null,
    });
    const progress = await loadCompetitionProgress(asClient({ rpc }));
    expect(progress?.settings[0]?.likesMissionXp).toBe(300);
  });
});

describe("competition reward input rules", () => {
  it("keeps the documented defaults and rejects fractional or excessive XP", () => {
    expect(DEFAULT_COMPETITION_REWARDS).toMatchObject({
      entryXp: 250,
      firstXp: 5000,
      secondXp: 3000,
      thirdXp: 2000,
      likesMissionXp: 300,
    });
    expect(
      competitionRewardSettingsSchema.safeParse({ ...DEFAULT_COMPETITION_REWARDS, entryXp: 2.5 })
        .success,
    ).toBe(false);
    expect(
      competitionRewardSettingsSchema.safeParse({ ...DEFAULT_COMPETITION_REWARDS, firstXp: 100001 })
        .success,
    ).toBe(false);
  });

  it("rejects place amounts that reverse the established reward order", () => {
    expect(
      competitionRewardSettingsSchema.safeParse({
        ...DEFAULT_COMPETITION_REWARDS,
        secondXp: 9000,
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate people and skipped places before finalization", () => {
    expect(
      finalizeCompetitionSchema.safeParse({ competitionId, first, second: first, third: null })
        .success,
    ).toBe(false);
    expect(
      finalizeCompetitionSchema.safeParse({ competitionId, first, second: null, third: second })
        .success,
    ).toBe(false);
    expect(
      finalizeCompetitionSchema.safeParse({ competitionId, first, second, third: null }).success,
    ).toBe(true);
  });
});
