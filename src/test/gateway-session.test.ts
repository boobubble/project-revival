import { afterEach, expect, it, vi } from "vitest";
import {
  startChatGatewaySession,
  type ChatGatewayConnectionState,
} from "@/lib/chat/gateway-session";

const userId = "11111111-1111-4111-8111-111111111111";
const messageId = "22222222-2222-4222-8222-222222222222";
const roomId = "33333333-3333-4333-8333-333333333333";

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];

  send(value: string) {
    this.sent.push(value);
  }

  close() {
    this.readyState = 3;
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(value: unknown) {
    this.onmessage?.({ data: JSON.stringify(value) });
  }

  frame(type: string) {
    return this.sent.map((value) => JSON.parse(value)).find((frame) => frame.type === type);
  }
}

async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}

function makeSession(
  options: {
    kind?: "user" | "guest";
    readCredential?: () => Promise<
      | { kind: "user"; userId: string; accessToken: string }
      | { kind: "guest"; guestId: string; ticket: string }
      | null
    >;
  } = {},
) {
  const kind = options.kind ?? "user";
  const sockets: FakeSocket[] = [];
  const states: ChatGatewayConnectionState[] = [];
  const onFrame = vi.fn();
  const onAuthenticated = vi.fn();
  const createSocket = vi.fn(() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket as unknown as WebSocket;
  });
  const session = startChatGatewaySession({
    identity: { kind, id: kind === "user" ? userId : messageId },
    endpoint: "wss://gateway.example/secure-test",
    readCredential:
      options.readCredential ??
      (kind === "user"
        ? vi.fn(async () => ({
            kind: "user" as const,
            userId,
            accessToken: "fixture.access.token",
          }))
        : vi.fn(async () => ({
            kind: "guest" as const,
            guestId: messageId,
            ticket: "fixture.ticket",
          }))),
    createSocket,
    onState: (state) => states.push(state),
    onFrame,
    onAuthenticated,
  });
  return { session, sockets, states, onFrame, onAuthenticated, createSocket };
}

afterEach(() => vi.useRealTimers());

it("authenticates users, persists messages, and acknowledges read receipts", async () => {
  const fixture = makeSession();
  await settle();
  const socket = fixture.sockets[0];
  expect(fixture.createSocket).toHaveBeenCalledWith("wss://gateway.example/secure-test");
  socket?.open();
  await settle();
  expect(socket?.frame("authenticate")).toEqual({
    type: "authenticate",
    token: "fixture.access.token",
  });
  socket?.receive({ type: "authenticated", userId });
  fixture.session.setTarget({ roomId, conversationId: null });
  expect(socket?.frame("join")).toMatchObject({
    type: "join",
    target: { roomId, conversationId: null },
  });

  const pending = fixture.session.sendMessage({
    target: { roomId, conversationId: null },
    clientMessageId: messageId,
    body: "Hello",
    replyToId: null,
    attachmentPaths: [],
  });
  const send = socket?.frame("send_message");
  expect(send).toMatchObject({ type: "send_message", clientMessageId: messageId, body: "Hello" });
  socket?.receive({
    type: "message_ack",
    requestId: send?.requestId,
    ok: true,
    message: {
      id: messageId,
      seq: 1,
      senderUserId: userId,
      senderGuestId: null,
      senderName: "Member",
      senderAvatarUrl: null,
      body: "Hello",
      kind: "text",
      replyToId: null,
      createdAt: "2026-12-20T00:00:00.000Z",
      editedAt: null,
      deletedAt: null,
      clientMessageId: messageId,
      reactions: [],
    },
  });
  await expect(pending).resolves.toMatchObject({ ok: true, message: { id: messageId, seq: 1 } });
  const reading = fixture.session.markRead({ target: { roomId, conversationId: null }, seq: 1 });
  const readFrame = socket?.frame("mark_read");
  expect(readFrame).toMatchObject({ type: "mark_read", seq: 1 });
  socket?.receive({ type: "read_ack", requestId: readFrame?.requestId, ok: true });
  await expect(reading).resolves.toBe(true);
  socket?.receive({
    type: "read_receipt",
    target: { roomId, conversationId: null },
    userId,
    seq: 1,
  });
  expect(fixture.onFrame).toHaveBeenCalledWith(
    expect.objectContaining({ type: "read_receipt", userId, seq: 1 }),
  );
  expect(fixture.states.at(-1)?.status).toBe("authenticated");
  fixture.session.stop();
});

it("authenticates a guest with only the short-lived gateway ticket", async () => {
  const fixture = makeSession({ kind: "guest" });
  await settle();
  const socket = fixture.sockets[0];
  socket?.open();
  await settle();
  expect(socket?.frame("authenticate_guest")).toEqual({
    type: "authenticate_guest",
    ticket: "fixture.ticket",
  });
  expect(JSON.stringify(socket?.sent)).not.toContain("yz_guest");
  socket?.receive({ type: "authenticated", guestId: messageId });
  expect(fixture.states.at(-1)?.status).toBe("authenticated");
  fixture.session.stop();
});

it("does not open a socket when the credential belongs to another identity", async () => {
  const fixture = makeSession({
    readCredential: vi.fn(async () => ({
      kind: "user" as const,
      userId: "99999999-9999-4999-8999-999999999999",
      accessToken: "wrong.account.token",
    })),
  });
  await settle();
  expect(fixture.createSocket).not.toHaveBeenCalled();
  expect(fixture.states.at(-1)?.status).toBe("idle");
  fixture.session.stop();
});

it("rejoins the selected target after reconnecting and requests history recovery", async () => {
  vi.useFakeTimers();
  const fixture = makeSession();
  await settle();
  const first = fixture.sockets[0];
  first?.open();
  await settle();
  first?.receive({ type: "authenticated", userId });
  fixture.session.setTarget({ roomId, conversationId: null });
  first?.close();
  first?.onclose?.();
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");
  await vi.advanceTimersByTimeAsync(1_000);
  await settle();
  const second = fixture.sockets[1];
  second?.open();
  await settle();
  second?.receive({ type: "authenticated", userId });
  expect(second?.frame("join")).toMatchObject({
    type: "join",
    target: { roomId, conversationId: null },
  });
  expect(fixture.states.at(-1)?.status).toBe("authenticated");
  expect(fixture.onAuthenticated).toHaveBeenCalledTimes(2);
  fixture.session.stop();
});
it("never reports authenticated on open alone and recovers from auth_error", async () => {
  vi.useFakeTimers();
  const fixture = makeSession();
  await settle();
  fixture.sockets[0]?.open();
  await settle();
  expect(fixture.states.at(-1)?.status).toBe("connecting");
  fixture.sockets[0]?.receive({ type: "auth_error" });
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");
  await vi.advanceTimersByTimeAsync(1000);
  expect(fixture.sockets).toHaveLength(2);
  fixture.session.stop();
});

it("reconnects silent suspended sockets and releases heartbeat listeners on stop", async () => {
  vi.useFakeTimers();
  const fixture = makeSession();
  await settle();
  const socket = fixture.sockets[0];
  socket?.open();
  await settle();
  socket?.receive({ type: "authenticated", userId });
  await vi.advanceTimersByTimeAsync(25_000);
  expect(socket?.frame("ping")).toEqual({ type: "ping" });
  await vi.advanceTimersByTimeAsync(50_000);
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");
  fixture.session.stop();
  expect(vi.getTimerCount()).toBe(0);
});

it("refreshes credentials immediately on token rotation and rejoins after approval", async () => {
  const fixture = makeSession();
  await settle();
  fixture.sockets[0]?.open();
  await settle();
  fixture.sockets[0]?.receive({ type: "authenticated", userId });
  fixture.session.setTarget({ roomId, conversationId: null });
  fixture.session.reconnectNow();
  await settle();
  expect(fixture.sockets).toHaveLength(2);
  fixture.sockets[1]?.open();
  await settle();
  fixture.sockets[1]?.receive({ type: "authenticated", userId });
  expect(fixture.sockets[1]?.frame("join")).toMatchObject({
    target: { roomId, conversationId: null },
  });
  fixture.session.stop();
});

it("rejects unacknowledged sends so the existing same-ID Supabase fallback can run", async () => {
  vi.useFakeTimers();
  const fixture = makeSession();
  await settle();
  fixture.sockets[0]?.open();
  await settle();
  fixture.sockets[0]?.receive({ type: "authenticated", userId });
  const pending = fixture.session.sendMessage({
    target: { roomId, conversationId: null },
    clientMessageId: messageId,
    body: "Hello",
    replyToId: null,
    attachmentPaths: [],
  });
  const assertion = expect(pending).rejects.toThrow("acknowledgment timed out");
  await vi.advanceTimersByTimeAsync(10_000);
  await assertion;
  expect(fixture.sockets[0]?.frame("send_message")).toMatchObject({ clientMessageId: messageId });
  fixture.session.stop();
});

it("acknowledges canonical device receipt explicitly, never automatically from a message hint", async () => {
  const fixture = makeSession();
  await settle();
  const socket = fixture.sockets[0];
  socket?.open();
  await settle();
  socket?.receive({ type: "authenticated", userId });
  const target = { roomId, conversationId: null };
  socket?.receive({ type: "message", target, messageId });
  expect(socket?.frame("device_received")).toBeUndefined();
  const ack = fixture.session.acknowledgeReceived(target, [messageId]);
  const command = socket?.frame("device_received");
  expect(command).toMatchObject({ target, messageIds: [messageId] });
  socket?.receive({ type: "delivery_ack", requestId: command?.requestId, ok: true });
  await expect(ack).resolves.toBe(true);
  fixture.session.requestDeliveryState(target, [messageId]);
  expect(socket?.frame("get_delivery_state")).toMatchObject({ target, messageIds: [messageId] });
  fixture.session.stop();
});

it("ignores a stale join acknowledgment while the newer target is pending", async () => {
  const fixture = makeSession();
  await settle();
  const socket = fixture.sockets[0];
  socket?.open();
  await settle();
  socket?.receive({ type: "authenticated", userId });
  const first = { roomId, conversationId: null },
    second = { roomId: null, conversationId: messageId };
  fixture.session.setTarget(first);
  const old = socket?.frame("join");
  fixture.session.setTarget(second);
  const joins = socket?.sent.map((v) => JSON.parse(v)).filter((f) => f.type === "join") ?? [];
  const latest = joins[1];
  expect(joins).toHaveLength(2);
  socket?.receive({ type: "join_ack", requestId: old?.requestId, ok: true, target: first });
  fixture.session.setTarget(second);
  expect(socket?.sent.map((v) => JSON.parse(v)).filter((f) => f.type === "join")).toHaveLength(2);
  expect(fixture.onFrame).not.toHaveBeenCalled();
  socket?.receive({ type: "join_ack", requestId: latest?.requestId, ok: true, target: second });
  expect(fixture.onFrame).toHaveBeenCalledTimes(1);
  fixture.session.stop();
});
it("closing during an in-flight join leaves that target and ignores its late acknowledgment", async () => {
  const fixture = makeSession();
  await settle();
  const socket = fixture.sockets[0];
  socket?.open();
  await settle();
  socket?.receive({ type: "authenticated", userId });
  const target = { roomId: null, conversationId: messageId };
  fixture.session.setTarget(target);
  const join = socket?.frame("join");
  fixture.session.setTarget(null);
  expect(socket?.frame("leave")).toEqual({ type: "leave", target });
  socket?.receive({ type: "join_ack", requestId: join?.requestId, ok: true, target });
  expect(fixture.onFrame).not.toHaveBeenCalled();
  fixture.session.setTarget(null);
  expect(socket?.sent.map((v) => JSON.parse(v)).filter((f) => f.type === "leave")).toHaveLength(1);
  fixture.session.stop();
});
