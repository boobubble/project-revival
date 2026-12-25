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
import { deleteChatMessage, sendChatMessage, listChatMessages, listOfflineChatMembers, endChatPresence } from "@/lib/chat/chat.functions";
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

describe("current username display preserves authorized message identity", () => {
 it("loads current sender names without changing message IDs, bodies, or guest/system snapshots", async () => {
  const row = {id:"saved",seq:12,sender_user_id:"alice",sender_guest_id:null,sender_name:"old_name",sender_avatar_url:null,body:"unchanged history",kind:"text",reply_to_id:null,created_at:"2026-12-03",edited_at:null,deleted_at:null,client_message_id:data.clientMessageId};
  mock.rpc.mockResolvedValue({ok:true,data:[row,{...row,id:"guest",sender_user_id:null,sender_guest_id:"guest-id",sender_name:"Guest nickname"},{...row,id:"notice",kind:"system",sender_name:"System snapshot"}]});
  const profiles = vi.fn(async () => ({data:[{id:"alice",display_name:"new_username",avatar_url:null}],error:null}));
  mock.from.mockImplementation((table:string) => ({select:()=>({in:table==="profiles" ? profiles : async()=>({data:[],error:null})})}));
  const result = await listChatMessages({data:{target:data.target,beforeSeq:null,afterSeq:null,limit:50}});
  expect(result).toMatchObject({ok:true,data:[{id:"saved",body:"unchanged history",senderUserId:"alice",senderName:"new_username"},{id:"guest",senderName:"Guest nickname"},{id:"notice",senderName:"System snapshot"}]});
  expect(profiles).toHaveBeenCalledWith("id",["alice"]);
  expect(mock.rpc.mock.invocationCallOrder[0]).toBeLessThan(mock.from.mock.invocationCallOrder[0]!);
 });
});

 describe("self-deletion endpoint fails closed", () => {
  it.each(["user", "guest"])("rejects %s including forged sender payloads without calling the database", async (kind) => {
   mock.actor.mockResolvedValue({kind,userId:kind === "user" ? "alice" : null,guestId:kind === "guest" ? "guest" : null});
   expect(await deleteChatMessage({data:{messageId:data.clientMessageId,userId:"admin",senderUserId:"admin",guestId:"forged"}})).toEqual({ok:false,error:"Message deletion is disabled. Your message history is retained."});
   expect(mock.rpc).not.toHaveBeenCalled();expect(mock.from).not.toHaveBeenCalled();
  });
 });
