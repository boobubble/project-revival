import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/chat/chat.server", () => ({
  rpc: mock.rpc,
  supabaseAdmin: { from: mock.from },
  fail: (error: string) => ({ ok: false, error }),
}));
import { readMessageUpdates } from "@/lib/chat/message-updates.server";
const actor = { kind: "user" as const, userId: "alice", guestId: null, name: "Alice" };
const target = { roomId: "authorized-room", conversationId: null };
beforeEach(() => vi.resetAllMocks());
describe("targeted event read authorization", () => {
  it("rejects signed-out callers before privileged reads", async () => {
    const result = await readMessageUpdates({ kind: "none", userId: null, guestId: null }, target, [
      "id",
    ]);
    expect(result.ok).toBe(false);
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("rechecks current V5 permissions before looking up a broadcast ID", async () => {
    mock.rpc.mockResolvedValue({ ok: false, error: "forbidden" });
    expect((await readMessageUpdates(actor, target, ["id"])).ok).toBe(false);
    expect(mock.rpc).toHaveBeenCalledWith(
      "chat_list_messages",
      expect.objectContaining({
        _user_id: "alice",
        _room_id: "authorized-room",
        _limit: 1,
      }),
    );
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("scopes IDs to the authorized target and filters currently blocked senders", async () => {
    mock.rpc.mockResolvedValue({ ok: true, data: [] });
    const query = { select: vi.fn(), in: vi.fn(), eq: vi.fn(), is: vi.fn(), order: vi.fn() };
    for (const fn of [query.select, query.in, query.eq, query.is]) fn.mockReturnValue(query);
    query.order.mockResolvedValue({
      data: [
        { id: "visible", sender_user_id: "bob" },
        { id: "hidden", sender_user_id: "blocked" },
      ],
      error: null,
    });
    mock.from.mockImplementation((table: string) =>
      table === "chat_user_blocks"
        ? {
            select: () => ({
              eq: async () => ({ data: [{ blocked_id: "blocked" }], error: null }),
            }),
          }
        : query,
    );
    const result = await readMessageUpdates(actor, target, ["visible", "hidden"]);
    expect(result).toEqual({ ok: true, data: [{ id: "visible", sender_user_id: "bob" }] });
    expect(query.in).toHaveBeenCalledWith("id", ["visible", "hidden"]);
    expect(query.eq).toHaveBeenCalledWith("room_id", "authorized-room");
    expect(query.is).toHaveBeenCalledWith("conversation_id", null);
  });
  it("fails closed when the current block-list lookup fails", async () => {
    mock.rpc.mockResolvedValue({ ok: true, data: [] });
    mock.from.mockReturnValue({
      select: () => ({ eq: async () => ({ error: { message: "offline" } }) }),
    });
    expect((await readMessageUpdates(actor, target, ["id"])).ok).toBe(false);
    expect(mock.from).toHaveBeenCalledTimes(1);
  });
});
