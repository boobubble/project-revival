import { afterEach, expect, it, vi } from "vitest";
import {
  CHAT_GATEWAY_ENDPOINT,
  startChatGatewayConnection,
  type ChatGatewayConnectionState,
} from "@/lib/chat/gateway";

const userId = "11111111-1111-4111-8111-111111111111";
type TestSession = { userId: string; accessToken: string };

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn(() => {
    this.readyState = 3;
  });

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(data: unknown) {
    this.onmessage?.({ data });
  }

  disconnect() {
    this.readyState = 3;
    this.onclose?.();
  }
}

function createConnection(
  readSession: () => Promise<TestSession | null> = vi.fn(async () => ({
    userId,
    accessToken: "fixture.token",
  })),
  options: { timeoutMs?: number; reconnect?: boolean } = {},
) {
  const sockets: FakeSocket[] = [];
  const states: ChatGatewayConnectionState[] = [];
  const createSocket = vi.fn(() => {
    const socket = new FakeSocket();
    sockets.push(socket);
    return socket as unknown as WebSocket;
  });
  const stop = startChatGatewayConnection({
    ...options,
    userId,
    readSession,
    createSocket,
    onState: (state) => states.push(state),
  });
  return { sockets, states, createSocket, readSession, stop };
}

async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}

afterEach(() => vi.useRealTimers());

it("honors an administrator's disabled reconnection setting", async () => {
  vi.useFakeTimers();
  const fixture = createConnection(undefined, { reconnect: false });
  await settle();
  fixture.sockets[0]?.open();
  await settle();
  fixture.sockets[0]?.disconnect();
  await vi.advanceTimersByTimeAsync(30000);
  expect(fixture.states.at(-1)?.status).toBe("error");
  expect(fixture.sockets).toHaveLength(1);
  fixture.stop();
});

it("honors the configured authentication timeout", async () => {
  vi.useFakeTimers();
  const fixture = createConnection(undefined, { timeoutMs: 2000 });
  await settle();
  fixture.sockets[0]?.open();
  await settle();
  await vi.advanceTimersByTimeAsync(1999);
  expect(fixture.states.at(-1)?.status).toBe("connecting");
  await vi.advanceTimersByTimeAsync(1);
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");
  fixture.stop();
});

it("does not open a socket without a matching signed-in session", async () => {
  const fixture = createConnection(vi.fn(async () => null));
  await settle();
  expect(fixture.createSocket).not.toHaveBeenCalled();
  expect(fixture.states.at(-1)?.status).toBe("idle");
  fixture.stop();
});

it("authenticates with the current token and exposes no token in status", async () => {
  const fixture = createConnection();
  await settle();
  const socket = fixture.sockets[0];
  expect(fixture.createSocket).toHaveBeenCalledWith(CHAT_GATEWAY_ENDPOINT);
  socket?.open();
  await settle();
  expect(socket?.send).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ type: "authenticate", token: "fixture.token" }),
  );
  socket?.receive(JSON.stringify({ type: "authenticated", userId }));
  expect(fixture.states.at(-1)?.status).toBe("authenticated");
  expect(JSON.stringify(fixture.states)).not.toContain("fixture.token");
  fixture.stop();
  expect(socket?.close).toHaveBeenCalledOnce();
});

it("retries authentication failures with a fresh session token", async () => {
  vi.useFakeTimers();
  let token = "expired.fixture.token";
  const fixture = createConnection(vi.fn(async () => ({ userId, accessToken: token })));
  await settle();
  const first = fixture.sockets[0];
  first?.open();
  await settle();
  first?.receive(JSON.stringify({ type: "auth_error" }));
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");

  token = "refreshed.fixture.token";
  await vi.advanceTimersByTimeAsync(1_000);
  await settle();
  const second = fixture.sockets[1];
  second?.open();
  await settle();
  expect(second?.send).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ type: "authenticate", token: "refreshed.fixture.token" }),
  );
  expect(JSON.stringify(fixture.states)).not.toContain("fixture.token");
  fixture.stop();
});

it("reconnects after a dropped connection and closes on cleanup", async () => {
  vi.useFakeTimers();
  const fixture = createConnection();
  await settle();
  const first = fixture.sockets[0];
  first?.open();
  await settle();
  first?.receive(JSON.stringify({ type: "authenticated", userId }));
  first?.disconnect();
  expect(fixture.states.at(-1)?.status).toBe("reconnecting");

  await vi.advanceTimersByTimeAsync(1_000);
  await settle();
  expect(fixture.sockets).toHaveLength(2);
  const second = fixture.sockets[1];
  fixture.stop();
  expect(second?.close).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fixture.sockets).toHaveLength(2);
});

it("keeps independent connections for multiple tabs", async () => {
  const first = createConnection();
  const second = createConnection();
  await settle();
  expect(first.sockets).toHaveLength(1);
  expect(second.sockets).toHaveLength(1);
  expect(first.sockets[0]).not.toBe(second.sockets[0]);
  first.stop();
  second.stop();
});
it("uses the supplied installation endpoint instead of the Yaarzo default", async () => {
  const socket = new FakeSocket();
  const createSocket = vi.fn(() => socket as unknown as WebSocket);
  const stop = startChatGatewayConnection({
    endpoint: "wss://realtime.example.net/chat",
    userId,
    readSession: async () => ({ userId, accessToken: "fixture" }),
    createSocket,
    onState: vi.fn(),
  });
  await settle();
  expect(createSocket).toHaveBeenCalledWith("wss://realtime.example.net/chat");
  stop();
});
