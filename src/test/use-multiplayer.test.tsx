import { it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { useMultiplayer } from "@/lib/games/use-multiplayer";
const mocks = vi.hoisted(() => ({
  sockets: [] as {
    connected: boolean;
    handlers: Map<string, (...args: unknown[]) => void>;
    requests: {
      event: string;
      input: unknown;
      ack: (error: Error | null, value: unknown) => void;
    }[];
    connect: () => void;
    disconnect: () => void;
  }[],
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: "test-token" } } }) },
  },
}));
vi.mock("socket.io-client", () => ({
  io: () => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const requests: (typeof mocks.sockets)[number]["requests"] = [];
    const socket = {
      connected: false,
      handlers,
      requests,
      on: (event: string, fn: (...args: unknown[]) => void) => {
        handlers.set(event, fn);
        return socket;
      },
      connect: () => {
        socket.connected = true;
        handlers.get("connect")?.();
      },
      disconnect: () => {
        socket.connected = false;
      },
      timeout: () => socket,
      emit: (event: string, input: unknown, ack: (error: Error | null, value: unknown) => void) => {
        requests.push({ event, input, ack });
        return socket;
      },
    };
    mocks.sockets.push(socket);
    return socket;
  },
}));
afterEach(() => {
  cleanup();
  mocks.sockets.length = 0;
  vi.unstubAllEnvs();
});
const first = "11111111-1111-4111-8111-111111111111",
  second = "22222222-2222-4222-8222-222222222222";
const room = (id: string) => ({
  id,
  version: 1,
  hostId: "host",
  gameType: "UNO",
  private: true,
  maxPlayers: 2,
  status: "LOBBY",
  matchId: null,
  players: [],
  gameState: null,
  scoreboard: [],
});
it("room switches keep the connection and reject old events and late command acknowledgments", async () => {
  vi.stubEnv("VITE_YAARZO_MULTIPLAYER_URL", "https://authorized.example");
  const { result, rerender } = renderHook(({ target }) => useMultiplayer("host", 1, target), {
    initialProps: { target: undefined as string | undefined },
  });
  await waitFor(() => expect(result.current.status).toBe("connected"));
  const socket = mocks.sockets[0]!;
  let pending: Promise<unknown>;
  act(() => {
    pending = result.current.send("create", {});
  });
  // Handle rejection immediately; the eventual old acknowledgment must not select its room.
  const outcome = pending!.catch((e: Error) => e.message);
  rerender({ target: second });
  expect(mocks.sockets).toHaveLength(1);
  const resume = socket.requests.find((r) => r.event === "resume")!;
  act(() => {
    resume.ack(null, { ok: true, room: room(second) });
    socket.handlers.get("room")?.(room(first));
  });
  expect(result.current.room?.id).toBe(second);
  await act(async () => {
    socket.requests.find((r) => r.event === "create")!.ack(null, { ok: true, room: room(first) });
    await outcome;
  });
  expect(await outcome).toBe("Account or room changed");
  expect(result.current.room?.id).toBe(second);
});
it("identity transitions disconnect the old socket and discard its events", async () => {
  vi.stubEnv("VITE_YAARZO_MULTIPLAYER_URL", "https://authorized.example");
  const { result, rerender } = renderHook(({ id, revision }) => useMultiplayer(id, revision), {
    initialProps: { id: "host", revision: 1 },
  });
  await waitFor(() => expect(result.current.status).toBe("connected"));
  const old = mocks.sockets[0]!;
  rerender({ id: "other", revision: 2 });
  await waitFor(() => expect(mocks.sockets).toHaveLength(2));
  act(() => old.handlers.get("room")?.(room(first)));
  expect(old.connected).toBe(false);
  expect(result.current.room).toBeNull();
});
