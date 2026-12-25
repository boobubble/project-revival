import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  revision: 0,
  end: vi.fn(), logout: vi.fn(), leave: vi.fn(), heartbeat: vi.fn(),
  getMe: vi.fn(),
  guestTicket: vi.fn(),
  rooms: vi.fn(),
  conversations: vi.fn(),
  settings: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({ revision: mock.revision }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }), signOut: mock.logout } },
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: mock.end,
  listOfflineChatMembers: async () => ({ ok: true, data: [] }),
  getChatMe: mock.getMe,
  listChatRooms: mock.rooms,
  listChatConversations: mock.conversations,
  getChatUserSettings: mock.settings,
  searchChatMessages: vi.fn(),
  listChatMessages: vi.fn(),
  listChatMessageUpdates: vi.fn(),
  sendChatMessage: vi.fn(),
  chatHeartbeat: mock.heartbeat,
  guestJoin: vi.fn(),
  guestLeave: mock.leave,
  createGuestGatewayTicket: mock.guestTicket,
  toggleChatReaction: vi.fn(),
  markChatRead: vi.fn(),
  getChatPermissions: async () => ({ canModerate: false }),
  getChatReceipts: vi.fn(),
}));
import { useYaarzoChat } from "@/hooks/use-yaarzo-chat";

beforeEach(() => {
  vi.useFakeTimers();
  mock.revision = 0;
  mock.end.mockResolvedValue({ ok: true, data: null });
  mock.leave.mockResolvedValue({ ok: true });
  mock.logout.mockImplementation(async () => { mock.getMe.mockResolvedValue({ kind: "none" }); mock.conversations.mockResolvedValue({ok:true,data:[]}); return { error: null }; });
  mock.heartbeat.mockResolvedValue({ ok: true, data: [] });
  mock.getMe.mockResolvedValue({ kind: "user", id: "A", name: "Alice" });
  mock.guestTicket.mockResolvedValue({ ok: false, error: "Guest gateway is not configured." });
  mock.settings.mockResolvedValue({ blockedIds: [] });
  mock.rooms.mockResolvedValue({ ok: true, data: [] });
  mock.conversations.mockResolvedValue({ ok: true, data: [{ id: "A-private" }] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});
describe("chat identity isolation", () => {
  it("keeps the selected DM when refreshing same-account chat details", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    await act(async () => {
      hook.result.current.setTarget({ roomId: null, conversationId: "selected-dm", title: "Bob" });
    });
    mock.getMe.mockResolvedValue({ kind: "user", id: "A", name: "Updated Alice" });
    await act(async () => {
      await hook.result.current.refreshChatData();
    });
    expect(hook.result.current.target?.conversationId).toBe("selected-dm");
    expect(hook.result.current.me).toMatchObject({ id: "A", name: "Updated Alice" });
  });
  it("still clears the selected DM when a collection refresh detects a different identity", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    await act(async () => {
      hook.result.current.setTarget({
        roomId: null,
        conversationId: "A-private",
        title: "Alice's DM",
      });
    });
    mock.getMe.mockResolvedValue({ kind: "user", id: "B", name: "Bob" });
    await act(async () => {
      await hook.result.current.refreshChatData();
    });
    expect(hook.result.current.me).toMatchObject({ id: "B" });
    expect(hook.result.current.target).toBeNull();
  });
  it("rejects a delayed previous-account summary after switching users", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    expect(hook.result.current.me).toMatchObject({ id: "A" });
    let finish: ((value: unknown) => void) | undefined;
    mock.conversations.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    mock.getMe.mockResolvedValue({ kind: "user", id: "B", name: "Bob" });
    mock.conversations.mockResolvedValue({ ok: true, data: [{ id: "B-private" }] });
    await act(async () => {
      mock.revision++;
      hook.rerender();
    });
    await act(async () => {
      finish?.({ ok: true, data: [{ id: "A-private" }] });
    });
    expect(hook.result.current.me).toMatchObject({ id: "B" });
    expect(hook.result.current.conversations.map((row) => row.id)).toEqual(["B-private"]);
  });
  it("clears private state if the new identity's privacy lookup fails", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    expect(hook.result.current.conversations).toHaveLength(1);
    mock.getMe.mockResolvedValue({ kind: "user", id: "B", name: "Bob" });
    mock.settings.mockRejectedValue(new Error("Unavailable"));
    await act(async () => {
      mock.revision++;
      hook.rerender();
    });
    expect(hook.result.current.me).toEqual({ kind: "none" });
    expect(hook.result.current.conversations).toEqual([]);
    expect(hook.result.current.messages).toEqual([]);
    expect(hook.result.current.target).toBeNull();
  });
});

it("drains old heartbeats before logout and prevents the next identity from inheriting the old lobby", async () => {
 const hook=renderHook(()=>useYaarzoChat());await act(async()=>{});
 let finishBeat:((value:unknown)=>void)|undefined;
 mock.heartbeat.mockImplementationOnce(()=>new Promise(resolve=>{finishBeat=resolve;}));
 await act(async()=>hook.result.current.setTarget({roomId:"lobby",conversationId:null,title:"Lobby"}));
 let logout:Promise<boolean>|undefined;
 await act(async()=>{logout=hook.result.current.signOut();});
 expect(mock.end).not.toHaveBeenCalled();expect(mock.logout).not.toHaveBeenCalled();
 await act(async()=>{finishBeat?.({ok:true,data:[{userId:"A",name:"Alice"}]});await logout;});
 expect(mock.end.mock.invocationCallOrder[0]).toBeLessThan(mock.logout.mock.invocationCallOrder[0]!);
 expect(mock.leave).toHaveBeenCalledOnce();
 expect(hook.result.current.me).toEqual({kind:"none"});expect(hook.result.current.presence).toEqual([]);expect(hook.result.current.conversations).toEqual([]);
 // Account summaries are fetched as the new identity, not from the previous session's state.
 mock.getMe.mockResolvedValue({kind:"user",id:"B",name:"Bob"});mock.conversations.mockResolvedValue({ok:true,data:[{id:"B-private"}]});
 await act(async()=>{mock.revision++;hook.rerender();});
 expect(hook.result.current.me).toMatchObject({id:"B"});expect(hook.result.current.conversations).toEqual([{id:"B-private"}]);expect(hook.result.current.messages).toEqual([]);
});
