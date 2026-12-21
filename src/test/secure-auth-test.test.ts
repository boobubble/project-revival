import { afterEach, expect, it, vi } from "vitest";
import {
  readAuthTestResponse,
  SECURE_AUTH_TEST_ENDPOINT,
  startSecureAuthTest,
  type AuthTestState,
} from "@/lib/dev/secure-auth-test";

const userId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const session = { userId, accessToken: "fixture.header.signature" };
class FakeSocket {
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  send = vi.fn();
  close = vi.fn();
}
function fixture(readSession = vi.fn(async () => session as typeof session | null)) {
  const socket = new FakeSocket();
  const states: AuthTestState[] = [];
  const createSocket = vi.fn(() => socket as unknown as WebSocket);
  const stop = startSecureAuthTest({ readSession, createSocket, onState: (s) => states.push(s) });
  return { socket, states, createSocket, stop, readSession };
}
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}
afterEach(() => vi.useRealTimers());

it("requires an existing signed-in session before opening any socket", async () => {
  const f = fixture(vi.fn(async () => null));
  await settle();
  expect(f.createSocket).not.toHaveBeenCalled();
  expect(f.states.at(-1)?.authentication).toBe("failure");
  f.stop();
});
it("sends only the authentication frame to the exact authorized endpoint and hides tokens", async () => {
  const f = fixture();
  await settle();
  f.socket.onopen?.();
  await settle();
  expect(f.createSocket).toHaveBeenCalledWith(SECURE_AUTH_TEST_ENDPOINT);
  expect(f.socket.send).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ type: "authenticate", token: session.accessToken }),
  );
  f.socket.onmessage?.({
    data: JSON.stringify({ type: "authenticated", userId, token: session.accessToken }),
  });
  expect(f.states.at(-1)).toMatchObject({
    authentication: "success",
    userId,
    responseType: "authenticated",
  });
  expect(JSON.stringify(f.states)).not.toContain(session.accessToken);
  f.stop();
  expect(f.socket.close).toHaveBeenCalledOnce();
});
it("rejects a returned identity different from the current session", async () => {
  const f = fixture();
  await settle();
  f.socket.onopen?.();
  await settle();
  f.socket.onmessage?.({ data: JSON.stringify({ type: "authenticated", userId: otherId }) });
  expect(f.states.at(-1)).toMatchObject({ authentication: "failure", userId: null });
  expect(f.socket.close).toHaveBeenCalledOnce();
});
it("refreshes the session on open and sends nothing after account change", async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce(session)
    .mockResolvedValueOnce({ ...session, userId: otherId });
  const f = fixture(read);
  await settle();
  f.socket.onopen?.();
  await settle();
  expect(f.socket.send).not.toHaveBeenCalled();
  expect(f.states.at(-1)?.authentication).toBe("failure");
});
it("cancels pending session reads on unmount or identity cleanup", async () => {
  let resolve: (value: typeof session) => void = () => {};
  const f = fixture(
    vi.fn(
      () =>
        new Promise<typeof session>((r) => {
          resolve = r;
        }),
    ),
  );
  f.stop();
  resolve(session);
  await settle();
  expect(f.createSocket).not.toHaveBeenCalled();
});
it("closes sockets and prevents late callbacks from sending after cleanup", async () => {
  const f = fixture();
  await settle();
  const open = f.socket.onopen;
  const message = f.socket.onmessage;
  f.stop();
  open?.();
  message?.({ data: JSON.stringify({ type: "authenticated", userId }) });
  await settle();
  expect(f.socket.send).not.toHaveBeenCalled();
  expect(f.socket.onmessage).toBeNull();
  expect(f.states.at(-1)?.authentication).toBe("pending");
});
it("fails on close 1008 without exposing the server close reason", async () => {
  const f = fixture();
  await settle();
  f.socket.onclose?.({ code: 1008 });
  expect(f.states.at(-1)).toMatchObject({
    authentication: "failure",
    message: "Authentication rejected (1008).",
  });
});
it("times out and closes an unanswered test", async () => {
  vi.useFakeTimers();
  const f = fixture();
  await settle();
  await vi.advanceTimersByTimeAsync(15000);
  expect(f.states.at(-1)?.message).toBe("Authentication timed out.");
  expect(f.socket.close).toHaveBeenCalledOnce();
});
it("cannot confirm success before sending authentication", async () => {
  const f = fixture();
  await settle();
  f.socket.onmessage?.({ data: JSON.stringify({ type: "authenticated", userId }) });
  expect(f.states.at(-1)?.authentication).toBe("failure");
});
it("validates unknown frames and returns only allowlisted non-secret fields", () => {
  for (const value of [
    null,
    {},
    "null",
    "[]",
    "not json",
    JSON.stringify({ type: session.accessToken }),
    "a".repeat(4097),
  ]) {
    expect(readAuthTestResponse(value)).toBeNull();
  }
  expect(
    readAuthTestResponse(
      JSON.stringify({ type: "error", userId: session.accessToken, message: session.accessToken }),
    ),
  ).toEqual({ type: "error", userId: null });
});
it("honors an independent diagnostic endpoint and refuses an unconfigured installation", async () => {
  const createSocket = vi.fn(() => new FakeSocket() as unknown as WebSocket);
  const stop = startSecureAuthTest({
    endpoint: "wss://realtime.example.net/chat",
    readSession: async () => session,
    createSocket,
    onState: vi.fn(),
  });
  await settle();
  expect(createSocket).toHaveBeenCalledWith("wss://realtime.example.net/chat");
  stop();
  createSocket.mockClear();
  const states: AuthTestState[] = [];
  const stopMissing = startSecureAuthTest({
    endpoint: "",
    readSession: async () => session,
    createSocket,
    onState: (value) => states.push(value),
  });
  await settle();
  expect(createSocket).not.toHaveBeenCalled();
  expect(states.at(-1)?.message).toContain("Configure this installation");
  stopMissing();
});
