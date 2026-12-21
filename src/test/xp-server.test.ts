import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loadVisibleXp } from "@/lib/social/xp.server";
import { loadSocialPage } from "@/lib/social/social.server";
import { emptyPage, pageInputSchema } from "@/lib/social/contracts";

const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const client = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient<Database>;
const profile = {
  id,
  name: "Member",
  username: null,
  bio: null,
  avatarUrl: null,
  gender: null,
  friendship: "none",
  xp: 50,
  trendingScore: 0,
};

describe("existing XP RPC boundary", () => {
  it("keeps totals linked to each requested UUID and deduplicates reads", async () => {
    const rpc = vi
      .fn()
      .mockImplementation((_name, args) =>
        Promise.resolve({ data: args._profile_id === id ? 5250 : 0, error: null }),
      );
    expect(await loadVisibleXp(client(rpc), [id, other, id])).toEqual([
      { id, xp: 5250 },
      { id: other, xp: 0 },
    ]);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledWith("social_visible_xp", { _profile_id: id });
  });
  it.each([
    { data: null, error: { message: "profile_unavailable" } },
    { data: null, error: { code: "42501", message: "denied" } },
    { data: null, error: { code: "PGRST202", message: "missing" } },
    { data: -1, error: null },
    { data: "500", error: null },
    { data: Number.MAX_SAFE_INTEGER + 1, error: null },
  ])("does not turn an unavailable or malformed total into zero: %j", async (response) => {
    const rpc = vi.fn().mockResolvedValue(response);
    expect(await loadVisibleXp(client(rpc), [id])).toEqual([{ id, xp: null }]);
  });
  it("limits in-flight total reads to four", async () => {
    let active = 0,
      max = 0;
    const rpc = vi.fn().mockImplementation(async () => {
      active += 1;
      max = Math.max(max, active);
      await Promise.resolve();
      active -= 1;
      return { data: 0, error: null };
    });
    await loadVisibleXp(
      client(rpc),
      Array.from({ length: 30 }, (_, i) => String(i)),
    );
    expect(max).toBe(4);
  });
  it("retains server ranking XP while adding lifetime totals for period levels", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: { ...emptyPage(), ready: true, profiles: [profile], xp: 5250 },
        error: null,
      })
      .mockResolvedValueOnce({ data: 5250, error: null });
    const page = await loadSocialPage(
      client(rpc),
      id,
      pageInputSchema.parse({ section: "leaderboard", period: "week" }),
    );
    expect(page.profiles[0]).toMatchObject({ xp: 50, totalXp: 5250 });
    expect(page.xp).toBe(5250);
  });
  it("preserves successful all-time reads without an extra query", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { ...emptyPage(), ready: true, profiles: [profile], xp: 50 },
      error: null,
    });
    const page = await loadSocialPage(
      client(rpc),
      id,
      pageInputSchema.parse({ section: "leaderboard" }),
    );
    expect(page.profiles[0]?.xp).toBe(50);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it("uses real totals in the profile fallback instead of fabricated zero", async () => {
    const query = { select: vi.fn(), order: vi.fn(), range: vi.fn(), eq: vi.fn() };
    query.select.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.range.mockReturnValue(query);
    query.eq.mockResolvedValue({
      data: [
        { id, display_name: "Member", username: null, bio: null, avatar_url: null, gender: null },
      ],
      error: null,
    });
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST202", message: "missing" } })
      .mockResolvedValueOnce({ data: 5250, error: null });
    const c = { rpc, from: vi.fn().mockReturnValue(query) } as unknown as SupabaseClient<Database>;
    const page = await loadSocialPage(c, id, pageInputSchema.parse({ section: "profile" }));
    expect(page.profiles[0]?.xp).toBe(5250);
    expect(page.xp).toBe(5250);
    expect(query.eq).toHaveBeenCalledWith("id", id);
  });
});
