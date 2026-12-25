import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ session: vi.fn(), setAuth: vi.fn(), channel: vi.fn(), remove: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: m.session }, realtime: { setAuth: m.setAuth }, channel: m.channel, removeChannel: m.remove } }));
import { subscribePersonalUnread } from "@/lib/chat/personal-notifications";
beforeEach(() => { vi.clearAllMocks(); m.setAuth.mockResolvedValue(undefined); m.remove.mockResolvedValue(undefined); });
it("shares one private subscription and removes it only after the last owner leaves", async () => {
  let broadcast: ((value: { payload: unknown }) => void) | undefined;
  const channel = { on: vi.fn((_event, _filter, fn) => { broadcast = fn; return channel; }), subscribe: vi.fn() };
  m.channel.mockReturnValue(channel); m.session.mockResolvedValue({ data: { session: { user: { id: "member-a" }, access_token: "test-token" } } });
  const a = vi.fn(), b = vi.fn(), stopA = subscribePersonalUnread("member-a", a), stopB = subscribePersonalUnread("member-a", b);
  await vi.waitFor(() => expect(channel.subscribe).toHaveBeenCalledOnce());
  expect(m.channel).toHaveBeenCalledWith("user:member-a", { config: { private: true } });
  broadcast?.({ payload: { conversation_id: "11111111-1111-4111-8111-111111111111", seq: 1 } });
  expect(a).toHaveBeenCalledOnce(); expect(b).toHaveBeenCalledOnce();
  stopA(); expect(m.remove).not.toHaveBeenCalled(); stopB(); expect(m.remove).toHaveBeenCalledWith(channel);
});
it("does not join a user topic for an unverified or changed identity", async () => {
  m.session.mockResolvedValue({ data: { session: { user: { id: "other" }, access_token: "test-token" } } });
  const stop = subscribePersonalUnread("member-b", vi.fn()); await Promise.resolve(); await Promise.resolve();
  expect(m.channel).not.toHaveBeenCalled(); stop();
});
it("ignores a delayed authentication result after cleanup", async () => {
  let resolve: ((value: unknown) => void) | undefined;
  m.session.mockReturnValue(new Promise((r) => { resolve = r; }));
  const stop = subscribePersonalUnread("member-c", vi.fn()); stop(); resolve?.({ data: { session: { user: { id: "member-c" }, access_token: "test-token" } } });
  await Promise.resolve(); await Promise.resolve(); expect(m.channel).not.toHaveBeenCalled();
});
