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
vi.mock("@tanstack/react-start/server", () => ({ deleteCookie: vi.fn(), setCookie: vi.fn(), setResponseHeader: vi.fn() }));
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
import { sendChatMessage, listOfflineChatMembers, endChatPresence } from "@/lib/chat/chat.functions";
const data = {
  target: { roomId: "10000000-0000-4000-8000-000000000001", conversationId: null },
  clientMessageId: "10000000-0000-4000-8000-000000000002",
  body: "hello",
  replyToId: null,
  attachmentPaths: [],
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.actor.mockResolvedValue({ kind: "user", userId: "alice", guestId: null });
});
describe("fast authoritative text acknowledgment", () => {
  it("acknowledges the V5 row without attachment or reaction queries", async () => {
    mock.rpc.mockResolvedValue({
      ok: true,
      data: {
        id: "saved",
        seq: 12,
        sender_user_id: "alice",
        sender_guest_id: null,
        sender_name: "Alice",
        sender_avatar_url: null,
        body: "hello",
        kind: "text",
        reply_to_id: null,
        created_at: "2026-12-03",
        edited_at: null,
        deleted_at: null,
        client_message_id: data.clientMessageId,
      },
    });
    const result = await sendChatMessage({ data });
    expect(result).toMatchObject({ ok: true, data: { id: "saved", seq: 12, body: "hello" } });
    expect(mock.actor).toHaveBeenCalledWith(false);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("does not acknowledge a rejected persistence call", async () => {
    mock.rpc.mockResolvedValue({ ok: false, error: "forbidden" });
    expect((await sendChatMessage({ data })).ok).toBe(false);
    expect(mock.from).not.toHaveBeenCalled();
  });
});

describe("private offline roster and logout server operations", () => {
 it("uses the verified account rather than a client-supplied identity", async () => {
  mock.rpc.mockResolvedValue({ok:true,data:[{user_id:"bob",display_name:"Bob",username:"bob",avatar_url:null,gender:null}]});
  const result = await listOfflineChatMembers({data:{roomId:data.target.roomId,search:"bob",offset:0}});
  expect(mock.rpc).toHaveBeenCalledWith("chat_offline_members", {_room_id:data.target.roomId,_user_id:"alice",_guest_id:null,_search:"bob",_offset:0});
  expect(result).toMatchObject({ok:true,data:[{name:"bob",status:"offline",userId:"bob"}]});
 });
 it("does not disclose profiles to an unsigned caller", async () => {
  mock.actor.mockResolvedValue({kind:"none",userId:null,guestId:null});
  expect((await listOfflineChatMembers({data:{roomId:data.target.roomId,search:"",offset:0}})).ok).toBe(false);
  expect(mock.rpc).not.toHaveBeenCalled();
 });
 it("ends only the verified actor presence", async () => {
  mock.rpc.mockResolvedValue({ok:true,data:null});
  expect((await endChatPresence()).ok).toBe(true);
  expect(mock.rpc).toHaveBeenCalledWith("chat_end_presence",{_user_id:"alice",_guest_id:null});
 });
});
