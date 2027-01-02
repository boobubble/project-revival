// @vitest-environment node
import { it, expect, vi, beforeEach, afterEach } from "vitest";
const m = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn(), cookie: vi.fn(), header: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: m.getUser } }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc } }));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: m.cookie,
  getRequestHeader: m.header,
  getRequestIP: vi.fn(),
  setResponseHeader: vi.fn(),
}));
import { resolveActor } from "@/lib/chat/chat.server";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture-key");
  m.header.mockReturnValue("Bearer header.payload.signature");
  m.cookie.mockReturnValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());
it("returns no actor when there is no bearer or guest cookie", async () => {
  m.header.mockReturnValue(undefined);
  expect(await resolveActor()).toEqual({ kind: "none", userId: null, guestId: null });
  expect(m.getUser).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("rechecks bearer identity on every call and rejects a later account denial", async () => {
  m.getUser
    .mockResolvedValueOnce({ data: { user: { id: "member-id" } }, error: null })
    .mockResolvedValueOnce({ data: { user: null }, error: { message: "account denied" } });
  expect(await resolveActor(false)).toEqual({
    kind: "user",
    userId: "member-id",
    guestId: null,
    name: "Yaarzo user",
  });
  expect(await resolveActor(false)).toEqual({ kind: "none", userId: null, guestId: null });
  expect(m.getUser).toHaveBeenCalledTimes(2);
  expect(m.getUser).toHaveBeenCalledWith("header.payload.signature");
});
it("a forged or expired token never supplies a client-selected user ID", async () => {
  m.getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid token" } });
  expect((await resolveActor(false)).kind).toBe("none");
});
it("guest cookies are resolved again after revocation rather than cached", async () => {
  m.header.mockReturnValue(undefined);
  m.cookie.mockReturnValue("a".repeat(64));
  m.rpc
    .mockResolvedValueOnce({
      data: [{ id: "guest-id", nickname: "Guest", gender: null }],
      error: null,
    })
    .mockResolvedValueOnce({ data: [], error: null });
  expect((await resolveActor(false)).kind).toBe("guest");
  expect((await resolveActor(false)).kind).toBe("none");
  expect(m.rpc).toHaveBeenCalledTimes(2);
});
