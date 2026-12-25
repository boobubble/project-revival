import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  revision: 0,
  me: vi.fn(),
  session: vi.fn(),
  ticket: vi.fn(),
  messages: vi.fn(),
  updates: vi.fn(),
  send: vi.fn(),
  receipts: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
  setAuth: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({ revision: mock.revision }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mock.session },
    realtime: { setAuth: mock.setAuth },
    channel: mock.channel,
    removeChannel: mock.removeChannel,
  },
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }),
  getChatMe: mock.me,
  searchChatMessages: vi.fn(),
  listChatMessages: mock.messages,
  listChatMessageUpdates: mock.updates,
  listChatRooms: async () => ({ ok: true, data: [] }),
  listChatConversations: async () => ({ ok: true, data: [] }),
  getChatUserSettings: async () => ({ blockedIds: [] }),
  getChatPermissions: async () => ({ canModerate: false, canSend: true }),
  getChatReceipts: mock.receipts,
  chatHeartbeat: async () => ({ ok: true, data: [] }),
  guestJoin: vi.fn(),
  guestLeave: vi.fn(),
  createGuestGatewayTicket: mock.ticket,
  markChatRead: async () => ({ ok: true, data: null }),
  sendChatMessage: mock.send,
  toggleChatReaction: vi.fn(),
}));
import { useYaarzoChat } from "@/hooks/use-yaarzo-chat";

type Channel = {
  topic: string;
  status?: (status: string) => void;
  on: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  state: "joined" | "closed";
  send: ReturnType<typeof vi.fn>;
};
const channels: Channel[] = [];
class GatewaySocket {
  static instances: GatewaySocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close = vi.fn(() => {
    this.readyState = 3;
  });
  send = vi.fn();

  constructor() {
    GatewaySocket.instances.push(this);
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  mock.revision = 0;
  channels.length = 0;
  GatewaySocket.instances = [];
  mock.me.mockResolvedValue({ kind: "user", id: "verified-user", name: "User" });
  mock.session.mockResolvedValue({
    data: { session: { user: { id: "verified-user" }, access_token: "test-only-token" } },
  });
  mock.ticket.mockResolvedValue({ ok: false, error: "Guest gateway is not configured." });
  mock.messages.mockResolvedValue({ ok: true, data: [] });
  mock.updates.mockResolvedValue({ ok: true, data: [] });
  mock.receipts.mockResolvedValue([]);
  mock.setAuth.mockResolvedValue(undefined);
  mock.removeChannel.mockResolvedValue(undefined);
  mock.channel.mockImplementation((topic: string) => {
    const channel: Channel = {
      topic,
      on: vi.fn(),
      subscribe: vi.fn(),
      state: "joined",
      send: vi.fn().mockResolvedValue("ok"),
    };
    channel.on.mockReturnValue(channel);
    channel.subscribe.mockImplementation((status?: (value: string) => void) => {
      if (status) channel.status = status;
      return channel;
    });
    channels.push(channel);
    return channel;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetAllMocks();
});
async function chooseDm(
  hook: ReturnType<typeof renderHook<ReturnType<typeof useYaarzoChat>, unknown>>,
) {
  await act(async () => {});
  await act(async () => {
    hook.result.current.setTarget({ roomId: null, conversationId: "dm-id", title: "DM" });
  });
}
describe("private Realtime lifecycle", () => {
  it("keeps guests off registered private channels until scoped transport is approved", async () => {
    vi.stubGlobal("WebSocket", GatewaySocket);
    mock.me.mockResolvedValue({ kind: "guest", id: "guest-1", name: "Guest" });
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    await act(async () => {
      hook.result.current.setTarget({ roomId: "lobby", conversationId: null, title: "Lobby" });
    });
    expect(mock.messages).toHaveBeenCalled();
    expect(mock.channel).not.toHaveBeenCalled();
    expect(mock.setAuth).not.toHaveBeenCalled();
    expect(GatewaySocket.instances).toHaveLength(0);
  });

  it("connects a registered account and closes its socket when that account signs out", async () => {
    vi.stubGlobal("WebSocket", GatewaySocket);
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    expect(GatewaySocket.instances).toHaveLength(1);
    const socket = GatewaySocket.instances[0];

    mock.me.mockResolvedValue({ kind: "none" });
    mock.session.mockResolvedValue({ data: { session: null } });
    mock.revision += 1;
    hook.rerender();
    await act(async () => {});

    expect(socket?.close).toHaveBeenCalledOnce();
    expect(GatewaySocket.instances).toHaveLength(1);
    hook.unmount();
  });
  it("reduces requests only after observed message delivery and keeps receipts off each tick", async () => {
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id: "loaded", seq: 10, clientMessageId: "loaded" }],
    });
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    if (!channel) throw new Error("Missing channel");
    const handler = channel.on.mock.calls.find(
      (args) => (args[1] as { event: string }).event === "message",
    )?.[2] as ((input: { payload: unknown }) => void) | undefined;
    if (!handler) throw new Error("Missing handler");
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id: "10000000-0000-4000-8000-000000000001", seq: 11, clientMessageId: "received" }],
    });
    await act(async () => {
      handler({
        payload: { payload: { id: "10000000-0000-4000-8000-000000000001", seq: 11, op: "insert" } },
      });
      await vi.advanceTimersByTimeAsync(40);
    });
    mock.messages.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14999);
    });
    expect(mock.messages).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(mock.messages).toHaveBeenCalledOnce();
    expect(mock.receipts).toHaveBeenCalledTimes(2);
  });
  it("bounds a flood of update hints and recovers through authorized history", async () => {
    mock.messages.mockResolvedValue({ ok: true, data: [{ id: "old", seq: 10, clientMessageId: "old" }] });
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    const handler = channel?.on.mock.calls.find(
      (args) => (args[1] as { event: string }).event === "message",
    )?.[2] as ((input: { payload: unknown }) => void) | undefined;
    if (!handler) throw new Error("Missing message handler");
    mock.messages.mockClear();
    await act(async () => {
      for (let i = 1; i <= 101; i++) handler({ payload: {
        id: `10000000-0000-4000-8000-${String(i).padStart(12, "0")}`, seq: i + 10, op: "update",
      } });
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(mock.updates).not.toHaveBeenCalled();
    expect(mock.messages).toHaveBeenCalledWith({ data: {
      target: { roomId: null, conversationId: "dm-id" }, afterSeq: null, beforeSeq: null,
    } });
  });
  it("retains one identity channel while switching active conversations", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    await act(async () =>
      hook.result.current.setTarget({ roomId: "room-2", conversationId: null, title: "Room" }),
    );
    expect(channels.filter((channel) => channel.topic === "user:verified-user")).toHaveLength(1);
    expect(mock.removeChannel).toHaveBeenCalledWith(expect.objectContaining({ topic: "dm:dm-id" }));
  });
  it("does not slow polling for a syntactically valid hint with no authorized row", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    const handler = channel?.on.mock.calls.find(
      (args) => (args[1] as { event: string }).event === "message",
    )?.[2] as ((input: { payload: unknown }) => void) | undefined;
    if (!handler) throw new Error("Missing message handler");
    await act(async () => {
      handler({ payload: { id: "10000000-0000-4000-8000-000000000001", seq: 11, op: "insert" } });
      await vi.advanceTimersByTimeAsync(40);
    });
    mock.messages.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mock.messages).toHaveBeenCalledOnce();
  });
  it.each(["room", "dm"])(
    "receives a persisted %s row before polling and deduplicates repeated doorbells",
    async (kind) => {
      mock.messages.mockResolvedValue({
        ok: true,
        data: [{ id: "old", seq: 10, clientMessageId: "old" }],
      });
      const hook = renderHook(() => useYaarzoChat());
      await chooseDm(hook);
      if (kind === "room")
        await act(async () => {
          hook.result.current.setTarget({ roomId: "lobby", conversationId: null, title: "Lobby" });
        });
      const channel = channels.find(
        (value) => value.topic === (kind === "room" ? "room:lobby" : "dm:dm-id"),
      );
      const handler = channel?.on.mock.calls.find(
        (args) => (args[1] as { event: string }).event === "message",
      )?.[2] as ((input: { payload: unknown }) => void) | undefined;
      if (!handler) throw new Error("Missing message handler");
      const persisted = {
        id: "10000000-0000-4000-8000-000000000001",
        seq: 11,
        clientMessageId: "new",
        body: "authorized text",
      };
      mock.messages.mockResolvedValue({ ok: true, data: [persisted] });
      mock.messages.mockClear();
      await act(async () => {
        for (let i = 0; i < 3; i++)
          handler({ payload: { id: persisted.id, seq: 11, op: "insert", body: "untrusted text" } });
        await vi.advanceTimersByTimeAsync(39);
      });
      expect(mock.messages).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(mock.messages).toHaveBeenCalledOnce();
      expect(hook.result.current.messages.filter((row) => row.id === persisted.id)).toEqual([
        persisted,
      ]);
      mock.messages.mockClear();
      await act(async () => {
        handler({ payload: { id: persisted.id, seq: 11, op: "insert" } });
        await vi.advanceTimersByTimeAsync(40);
      });
      expect(mock.messages).not.toHaveBeenCalled();
      mock.updates.mockResolvedValue({ ok: true, data: [{ ...persisted, body: "edited" }] });
      mock.messages.mockResolvedValue({ ok: true, data: [] });
      await act(async () => {
        handler({ payload: { id: persisted.id, seq: 11, op: "update" } });
        await vi.advanceTimersByTimeAsync(40);
      });
      expect(mock.updates).toHaveBeenCalledOnce();
      expect(hook.result.current.messages.find((row) => row.id === persisted.id)?.body).toBe("edited");
    },
  );
  it.each(["room", "dm"])(
    "publishes a %s hint only after persistence, without waiting on transport",
    async (kind) => {
      const hook = renderHook(() => useYaarzoChat());
      await chooseDm(hook);
      if (kind === "room")
        await act(async () => {
          hook.result.current.setTarget({ roomId: "lobby", conversationId: null, title: "Lobby" });
        });
      const channel = channels.find(
        (value) => value.topic === (kind === "room" ? "room:lobby" : "dm:dm-id"),
      );
      if (!channel) throw new Error("Missing active channel");
      channel.send.mockImplementation(() => new Promise(() => undefined));
      let finish: ((value: unknown) => void) | undefined;
      mock.send.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      await act(async () => {
        void hook.result.current.sendMessage("saved text");
      });
      expect(channel.send).not.toHaveBeenCalled();
      const pending = hook.result.current.messages[0];
      if (!pending) throw new Error("Missing pending row");
      const { state: _state, ...persisted } = pending;
      await act(async () =>
        finish?.({
          ok: true,
          data: { ...persisted, id: "10000000-0000-4000-8000-000000000001", seq: 11 },
        }),
      );
      expect(hook.result.current.messages[0]?.state).toBeUndefined();
      expect(channel.send).toHaveBeenCalledExactlyOnceWith({
        type: "broadcast",
        event: "message",
        payload: { id: "10000000-0000-4000-8000-000000000001", seq: 11, op: "insert" },
      });
    },
  );
  it("batches reaction updates without rereading loaded history", async () => {
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id: "loaded", seq: 10, clientMessageId: "loaded" }],
    });
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    if (!channel) throw new Error("Missing channel");
    const call = channel.on.mock.calls.find(
      (args) => (args[1] as { event: string }).event === "reaction",
    );
    const handler = call?.[2] as ((input: { payload: unknown }) => void) | undefined;
    if (!handler) throw new Error("Missing handler");
    mock.messages.mockClear();
    mock.messages.mockResolvedValue({ ok: true, data: [] });
    await act(async () => {
      for (let i = 0; i < 10; i++)
        handler({ payload: { message_id: "10000000-0000-4000-8000-000000000001" } });
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(mock.updates).toHaveBeenCalledOnce();
    expect(mock.messages).toHaveBeenCalledOnce();
    expect(mock.messages).toHaveBeenCalledWith({
      data: { target: { roomId: null, conversationId: "dm-id" }, afterSeq: 10, beforeSeq: null },
    });
  });
  it("shows pending immediately, coalesces repeated retry clicks and acknowledges once", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    let finish: ((value: unknown) => void) | undefined;
    mock.send.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () => {
      void hook.result.current.sendMessage("hello");
    });
    const pending = hook.result.current.messages[0];
    expect(pending?.state).toBe("pending");
    if (!pending) throw new Error("Missing optimistic row");
    await act(async () => {
      void hook.result.current.sendMessage("hello", pending);
    });
    expect(mock.send).toHaveBeenCalledOnce();
    await act(async () =>
      finish?.({ ok: true, data: { ...pending, id: "persisted", seq: 11, state: undefined } }),
    );
    expect(hook.result.current.messages).toHaveLength(1);
    expect(hook.result.current.messages[0]?.id).toBe("persisted");
    expect(hook.result.current.messages[0]?.state).toBeUndefined();
  });
  it("does not turn a polled persisted message into a failed send after a lost response", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    let fail: ((reason: Error) => void) | undefined;
    mock.send.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
    );
    await act(async () => {
      void hook.result.current.sendMessage("saved");
    });
    const pending = hook.result.current.messages[0];
    if (!pending) throw new Error("Missing optimistic row");
    const { state: _state, ...persisted } = pending;
    mock.messages.mockResolvedValue({ ok: true, data: [{ ...persisted, id: "saved", seq: 5 }] });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    await act(async () => fail?.(new Error("Response lost")));
    expect(hook.result.current.messages).toHaveLength(1);
    expect(hook.result.current.messages[0]?.id).toBe("saved");
    expect(hook.result.current.messages[0]?.state).toBeUndefined();
    expect(hook.result.current.error).toBeNull();
  });
  it("rejects a late send acknowledgment after switching targets", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    let finish: ((value: unknown) => void) | undefined;
    mock.send.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () => {
      void hook.result.current.sendMessage("old DM");
    });
    const pending = hook.result.current.messages[0];
    await act(async () =>
      hook.result.current.setTarget({ roomId: null, conversationId: "other", title: "Other" }),
    );
    await act(async () => finish?.({ ok: true, data: { ...pending, id: "old", seq: 5 } }));
    expect(hook.result.current.target?.conversationId).toBe("other");
    expect(hook.result.current.messages).toEqual([]);
    expect(channels.every((channel) => channel.send.mock.calls.length === 0)).toBe(true);
  });
  it("keeps polling after a disconnect, refreshes on reconnect and removes both channels", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    expect(channels.map((channel) => channel.topic)).toEqual(["user:verified-user", "dm:dm-id"]);
    const room = channels.find((channel) => channel.topic === "dm:dm-id");
    if (!room) throw new Error("Missing DM channel");
    await act(async () => {
      room.status?.("CHANNEL_ERROR");
    });
    expect(hook.result.current.realtime).toBe(false);
    const before = mock.messages.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(mock.messages.mock.calls.length).toBeGreaterThan(before);
    await act(async () => {
      room.status?.("SUBSCRIBED");
    });
    expect(hook.result.current.realtime).toBe(true);
    hook.unmount();
    expect(mock.removeChannel).toHaveBeenCalledTimes(2);
  });
  it("does not create a late channel when authentication completes after unmount", async () => {
    let finish: (() => void) | undefined;
    mock.setAuth.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    expect(mock.setAuth).toHaveBeenCalled();
    hook.unmount();
    await act(async () => {
      finish?.();
    });
    expect(channels.some((channel) => channel.topic === "user:verified-user")).toBe(false);
  });
  it("never subscribes with a different account's browser session", async () => {
    mock.session.mockResolvedValue({
      data: { session: { user: { id: "different-user" }, access_token: "test-only-token" } },
    });
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    expect(mock.setAuth).not.toHaveBeenCalled();
    expect(mock.channel).not.toHaveBeenCalled();
  });
});

describe("Postgres Changes receive lifecycle", () => {
  it("subscribes only to filtered INSERT and UPDATE, retaining reaction hints", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    if (!channel) throw new Error("Missing channel");
    const subscriptions = channel.on.mock.calls
      .filter((args) => args[0] === "postgres_changes")
      .map((args) => args[1]);
    expect(subscriptions).toEqual([
      {
        event: "INSERT",
        schema: "public",
        table: "chat_messages",
        filter: "conversation_id=eq.dm-id",
      },
      {
        event: "UPDATE",
        schema: "public",
        table: "chat_messages",
        filter: "conversation_id=eq.dm-id",
      },
    ]);
    expect(
      channel.on.mock.calls.some((args) => args[0] === "broadcast" && args[1].event === "reaction"),
    ).toBe(true);
  });
  it("renders only authorized rows and ignores late CDC after a target switch", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    const handler = channel?.on.mock.calls.find(
      (args) => args[0] === "postgres_changes" && args[1].event === "INSERT",
    )?.[2] as ((payload: unknown) => void) | undefined;
    if (!handler) throw new Error("Missing CDC handler");
    const id = "10000000-0000-4000-8000-000000000001";
    mock.messages.mockClear();
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id, seq: 1, clientMessageId: id, body: "authorized" }],
    });
    await act(async () => {
      handler({
        eventType: "INSERT",
        new: { id, room_id: null, conversation_id: "dm-id", body: "untrusted" },
      });
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(hook.result.current.messages[0]?.body).toBe("authorized");
    await act(async () =>
      hook.result.current.setTarget({ roomId: null, conversationId: "other", title: "Other" }),
    );
    mock.messages.mockClear();
    await act(async () => {
      handler({ eventType: "INSERT", new: { id, room_id: null, conversation_id: "dm-id" } });
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(mock.messages).not.toHaveBeenCalled();
  });
});

describe("latency-safe incremental updates", () => {
  it("does not reread an inserted CDC row already returned by its authorized cursor read", async () => {
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id: "old", seq: 10, clientMessageId: "old" }],
    });
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const channel = channels.find((value) => value.topic === "dm:dm-id");
    const handler = channel?.on.mock.calls.find(
      (args) => args[0] === "postgres_changes" && args[1].event === "INSERT",
    )?.[2] as ((payload: unknown) => void) | undefined;
    if (!handler) throw new Error("Missing CDC handler");
    const id = "10000000-0000-4000-8000-000000000001";
    mock.messages.mockClear();
    mock.messages.mockResolvedValue({
      ok: true,
      data: [{ id, seq: 11, clientMessageId: id, body: "authorized" }],
    });
    await act(async () => {
      handler({ eventType: "INSERT", new: { id, room_id: null, conversation_id: "dm-id" } });
      await vi.advanceTimersByTimeAsync(40);
    });
    expect(mock.messages).toHaveBeenCalledExactlyOnceWith({
      data: { target: { roomId: null, conversationId: "dm-id" }, afterSeq: 10, beforeSeq: null },
    });
    expect(mock.updates).not.toHaveBeenCalled();
    expect(hook.result.current.messages.at(-1)?.body).toBe("authorized");
  });
  it("retains ordered unique optimistic sends when acknowledgments arrive in reverse order", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    const finish: ((value: unknown) => void)[] = [];
    mock.send.mockImplementation(() => new Promise((resolve) => finish.push(resolve)));
    await act(async () => {
      void hook.result.current.sendMessage("first");
      void hook.result.current.sendMessage("second");
      void hook.result.current.sendMessage("third");
    });
    const pending = hook.result.current.messages;
    expect(pending.map((message) => message.body)).toEqual(["first", "second", "third"]);
    expect(new Set(pending.map((message) => message.clientMessageId)).size).toBe(3);
    expect(pending.every((message) => message.state === "pending")).toBe(true);
    for (const index of [2, 1, 0]) {
      const message = pending[index];
      const resolve = finish[index];
      if (!message || !resolve) throw new Error("Missing send");
      const { state: _state, ...row } = message;
      await act(async () =>
        resolve({ ok: true, data: { ...row, id: `saved-${index}`, seq: index + 1 } }),
      );
    }
    expect(hook.result.current.messages.map((message) => message.body)).toEqual([
      "first",
      "second",
      "third",
    ]);
    expect(hook.result.current.messages.every((message) => !message.state)).toBe(true);
  });
  it("keeps a failed retry's client ID and replaces it only after acknowledged persistence", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await chooseDm(hook);
    mock.send.mockResolvedValueOnce({ ok: false, error: "Disconnected" });
    await act(async () => {
      await hook.result.current.sendMessage("retry safely");
    });
    const failed = hook.result.current.messages[0];
    if (!failed) throw new Error("Missing failed message");
    expect(failed.state).toBe("failed");
    const { state: _state, ...row } = failed;
    mock.send.mockResolvedValueOnce({ ok: true, data: { ...row, id: "saved", seq: 1 } });
    await act(async () => {
      await hook.result.current.sendMessage("retry safely", failed);
    });
    expect(mock.send.mock.calls.map(([input]) => input.data.clientMessageId)).toEqual([
      failed.clientMessageId,
      failed.clientMessageId,
    ]);
    expect(hook.result.current.messages).toHaveLength(1);
    expect(hook.result.current.messages[0]).toMatchObject({
      id: "saved",
      clientMessageId: failed.clientMessageId,
    });
    expect(hook.result.current.messages[0]?.state).toBeUndefined();
  });
});

describe("same-room reselection preserves sent messages", () => {
  it("does not erase the optimistic own row while reselecting the already open lobby", async () => {
    const hook = renderHook(() => useYaarzoChat());
    await act(async () => {});
    await act(async () => hook.result.current.setTarget({ roomId: "lobby", conversationId: null, title: "Lobby" }));
    let acknowledge: ((value: unknown) => void) | undefined;
    mock.send.mockImplementationOnce(() => new Promise((resolve) => { acknowledge = resolve; }));
    await act(async () => { void hook.result.current.sendMessage("my visible message"); });
    const pending = hook.result.current.messages[0];
    expect(pending).toMatchObject({ body: "my visible message", state: "pending", senderUserId: "verified-user" });
    await act(async () => hook.result.current.setTarget({ roomId: "lobby", conversationId: null, title: "Lobby" }));
    expect(hook.result.current.messages).toHaveLength(1);
    await act(async () => acknowledge?.({ ok: true, data: { ...pending, id: "saved-own", seq: 9, state: undefined } }));
    expect(hook.result.current.messages).toHaveLength(1);
    expect(hook.result.current.messages[0]?.id).toBe("saved-own");
    expect(hook.result.current.messages[0]?.state).toBeUndefined();
  });
});
