import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ actor: vi.fn(), rpc: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (handler: (input: unknown) => unknown) => (input: unknown) => handler(input),
    };
    return builder;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ deleteCookie: vi.fn(), setCookie: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/chat/chat.server", () => ({
  GUEST_COOKIE: "guest",
  fail: (error: string) => ({ ok: false, error }),
  ipHash: vi.fn(),
  newGuestToken: vi.fn(),
  sha256Hex: vi.fn(),
  resolveActor: mock.actor,
  rpc: mock.rpc,
  supabaseAdmin: { from: mock.from },
}));
import { searchChatMessages } from "@/lib/chat/chat.functions";
const target = { roomId: "10000000-0000-4000-8000-000000000001", conversationId: null };
beforeEach(() => vi.resetAllMocks());
describe("search access boundary", () => {
  it("denies signed-out search without querying any rows", async () => {
    mock.actor.mockResolvedValue({ kind: "none", userId: null, guestId: null });
    expect(
      (await searchChatMessages({ data: { target, query: "hello", beforeSeq: null } })).ok,
    ).toBe(false);
    expect(mock.rpc).not.toHaveBeenCalled();
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("passes verified guest identity to V5 instead of reading with an admin query", async () => {
    mock.actor.mockResolvedValue({ kind: "guest", userId: null, guestId: "verified-guest" });
    mock.rpc.mockResolvedValue({ ok: true, data: [] });
    expect(
      await searchChatMessages({ data: { target, query: "hello", beforeSeq: null } }),
    ).toMatchObject({ ok: true, data: { messages: [], nextBeforeSeq: null, scanned: 0 } });
    expect(mock.rpc).toHaveBeenCalledWith("chat_list_messages", {
      _room_id: target.roomId,
      _conversation_id: null,
      _user_id: null,
      _guest_id: "verified-guest",
      _before_seq: null,
      _after_seq: null,
      _limit: 25,
    });
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("does not enrich or return rows when V5 denies the target", async () => {
    mock.actor.mockResolvedValue({ kind: "user", userId: "verified-user", guestId: null });
    mock.rpc.mockResolvedValue({ ok: false, error: "forbidden" });
    expect(
      (await searchChatMessages({ data: { target, query: "hello", beforeSeq: null } })).ok,
    ).toBe(false);
    expect(mock.from).not.toHaveBeenCalled();
  });
});
