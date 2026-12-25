import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { historySchema, leaderSchema, type GameType } from "./contracts";
import { isMissingContract } from "@/lib/social/contracts";
export async function gameRecords(
  client: SupabaseClient,
  userId: string,
  input: { game?: GameType | undefined; friends: boolean; page: number },
) {
  const board = await client.rpc("yaarzo_game_leaderboard", {
    _game: input.game ?? null,
    _friends: input.friends,
    _page: input.page,
  });
  let history = client
    .from("yaarzo_game_results")
    .select("match_id,game_type,placement,score,outcome,completed_at")
    .eq("user_id", userId)
    .order("completed_at", { ascending: false })
    .order("match_id")
    .range(input.page * 30, input.page * 30 + 30);
  if (input.game) history = history.eq("game_type", input.game);
  const result = await history;
  const parsed = z
    .object({ rows: z.array(leaderSchema), own: leaderSchema.nullable(), hasMore: z.boolean() })
    .safeParse(board.data);
  const records = z.array(historySchema).safeParse(result.data);
  if (board.error || result.error) {
    const failures = [board.error, result.error].filter((error) => error !== null);
    if (failures.every(isMissingContract))
      return {
        available: false as const,
        rows: [],
        own: null,
        hasMore: false,
        history: [],
        historyMore: false,
      };
    console.error("[games] records unavailable", { codes: failures.map((error) => error.code) });
    throw new Error("Game results could not be loaded. Please retry.");
  }
  if (!parsed.success || !records.success) {
    console.error("[games] invalid records response");
    throw new Error("Game results could not be loaded. Please retry.");
  }
  return {
    available: true as const,
    ...parsed.data,
    history: records.data.slice(0, 30),
    historyMore: records.data.length > 30,
  };
}
