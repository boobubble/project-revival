// @vitest-environment node
import { it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readAdminWorkspace } from "@/lib/social/admin-read.server";
function fixture(rows: unknown[] = [], error: unknown = null) {
  const calls: { method: string; args: unknown[] }[] = [];
  const chain: Record<string, unknown> = {
    then: (resolve: (v: unknown) => unknown) =>
      Promise.resolve({ data: rows, error }).then(resolve),
  };
  for (const method of ["select", "order", "range", "eq", "or", "ilike", "is"])
    chain[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return chain;
    };
  const client = { from: vi.fn(() => chain), rpc: vi.fn() } as unknown as SupabaseClient<Database>;
  return { client, calls };
}
const input = { section: "users", search: "", page: 0, filter: "all" };
const row = {
  id: "11111111-1111-4111-8111-111111111111",
  display_name: "Member",
  username: "member",
  bio: null,
  created_at: "2026-12-25T00:00:00Z",
};
it.each([30, 31])("admin pagination uses a real lookahead for %s rows", async (size) => {
  const f = fixture(Array.from({ length: size }, () => row));
  const result = await readAdminWorkspace(f.client, f.client, input);
  expect(result.rows).toHaveLength(30);
  expect(result.hasMore).toBe(size > 30);
  expect(f.calls).toContainEqual({ method: "range", args: [0, 30] });
});
it("user search matches username and display name, and exact IDs use equality", async () => {
  const f = fixture();
  await readAdminWorkspace(f.client, f.client, { ...input, search: "User_23" });
  expect(f.calls).toContainEqual({
    method: "or",
    args: ["display_name.ilike.%User\\_23%,username.ilike.%User\\_23%"],
  });
  const g = fixture();
  await readAdminWorkspace(g.client, g.client, { ...input, search: row.id });
  expect(g.calls).toContainEqual({ method: "eq", args: ["id", row.id] });
});
it("dashboard uses caller-checked database aggregates rather than a raw presence count", async () => {
  const f = fixture(),
    rpc = vi.spyOn(f.client, "rpc").mockResolvedValue({
      data: { users: 6, online_registered_users: 1, offline_registered_users: 5 },
      error: null,
    } as never);
  const result = await readAdminWorkspace(f.client, f.client, { ...input, section: "dashboard" });
  expect(rpc).toHaveBeenCalledWith("yaarzo_admin_overview");
  expect(f.client.from).not.toHaveBeenCalled();
  expect(result.stats["offline_registered_users"]).toBe(5);
});
it("activity search and pagination run before slicing on the server", async () => {
  const f = fixture(),
    rpc = vi
      .spyOn(f.client, "rpc")
      .mockResolvedValue({ data: { rows: [], hasMore: false }, error: null } as never);
  await readAdminWorkspace(f.client, f.client, {
    ...input,
    section: "activity-logs",
    search: "role",
    page: 2,
  });
  expect(rpc).toHaveBeenCalledWith("yaarzo_admin_activity", { _search: "role", _page: 2 });
});
it("backend errors never become empty successful records", async () => {
  const f = fixture([], { message: "private error" });
  await expect(readAdminWorkspace(f.client, f.client, input)).rejects.toThrow(
    "Administrative data could not be loaded.",
  );
});
