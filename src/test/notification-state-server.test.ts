// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ admin: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.admin } }));
import { loadNotificationState } from "@/lib/notifications/notification-state.server";
type Client = Parameters<typeof loadNotificationState>[0];
function chain(result: object) { const q: Record<string, unknown> = {}; for (const fn of ["select", "eq", "neq", "in", "gt", "is", "limit", "maybeSingle"]) q[fn] = () => q; q["then"] = (done: (v: object) => unknown) => Promise.resolve(result).then(done); return q; }
beforeEach(() => { m.admin.mockImplementation((table: string) => chain({ data: table === "social_preferences" ? { settings: { sound_notifications: true } } : [], error: null })); });
it("preserves preference types and reports real notification counts", async () => {
  const client = { from: () => chain({ data: [{ id: "one", link: "/social/feed" }], error: null }) } as unknown as Client;
  const result = await loadNotificationState(client, "member"); expect(result.counts.feed).toBe(1); expect(result.preferences["sound_notifications"]).toBe(true);
});
it("never substitutes zero unread for a failed notification read", async () => {
  const client = { from: () => chain({ data: null, error: { message: "offline" } }) } as unknown as Client;
  await expect(loadNotificationState(client, "member")).rejects.toThrow("could not be loaded");
});
it("never falls back to enabled preferences when settings cannot be read", async () => {
  m.admin.mockImplementation((table: string) => chain({ data: [], error: table === "social_preferences" ? { message: "offline" } : null }));
  const client = { from: () => chain({ data: [], error: null }) } as unknown as Client;
  await expect(loadNotificationState(client, "member")).rejects.toThrow("could not be loaded");
});
