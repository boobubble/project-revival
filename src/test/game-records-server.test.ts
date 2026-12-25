// @vitest-environment node
import { it, expect, vi, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { gameRecords } from "@/lib/games/games.server";
afterEach(() => vi.restoreAllMocks());
function fixture(
  board: unknown,
  error: unknown = null,
  rows: unknown[] = [],
  historyError: unknown = null,
) {
  const q: Record<string, unknown> = {
    then: (fn: (v: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: historyError }).then(fn),
  };
  for (const k of ["select", "eq", "order", "range"]) q[k] = () => q;
  return {
    rpc: vi.fn(async () => ({ data: board, error })),
    from: () => q,
  } as unknown as SupabaseClient;
}
const id = "11111111-1111-4111-8111-111111111111",
  input = { friends: false, page: 0 };
it("missing persistence contract stays explicitly unavailable", async () => {
  const client = fixture(null, { code: "PGRST202", message: "Could not find the function" });
  expect((await gameRecords(client, id, input)).available).toBe(false);
});
it("operational failures never masquerade as inactive persistence", async () => {
  const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const client = fixture(null, { code: "08006", message: "private service detail" });
  await expect(gameRecords(client, id, input)).rejects.toThrow("Game results could not be loaded.");
  expect(JSON.stringify(diagnostic.mock.calls)).not.toContain("private service detail");
});
it("malformed rankings fail closed rather than presenting empty rankings", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(gameRecords(fixture({ rows: [{ user_id: "fake" }] }), id, input)).rejects.toThrow(
    "Game results could not be loaded.",
  );
});
it("valid empty persistence is available and not a missing contract", async () => {
  const result = await gameRecords(fixture({ rows: [], own: null, hasMore: false }), id, input);
  expect(result.available).toBe(true);
  expect(result.history).toEqual([]);
});
it("history failures are not hidden by a healthy leaderboard", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(
    gameRecords(
      fixture({ rows: [], own: null, hasMore: false }, null, [], {
        code: "42501",
        message: "denied",
      }),
      id,
      input,
    ),
  ).rejects.toThrow("Game results could not be loaded.");
});
