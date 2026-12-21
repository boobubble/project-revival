import { it, expect } from "vitest";
import { acceptGameRoom, gameCommandRetry } from "@/lib/games/recovery";
import type { GameRoom } from "@/lib/games/contracts";
const room: GameRoom = {
  id: "11111111-1111-4111-8111-111111111111",
  version: 4,
  hostId: "host",
  gameType: "UNO",
  private: true,
  maxPlayers: 2,
  status: "LOBBY",
  matchId: null,
  players: [],
  gameState: null,
  scoreboard: [],
};
it("preserves retry UUID and expected version after a live update without acknowledgment", () => {
  const pending = gameCommandRetry(
    null,
    room.id,
    4,
    "ACTION",
    { action: "DRAW_CARD" },
    () => "original",
  );
  const retry = gameCommandRetry(
    pending,
    room.id,
    5,
    "ACTION",
    { action: "DRAW_CARD" },
    () => "wrong",
  );
  expect(retry).toBe(pending);
  expect(retry.version).toBe(4);
  expect(retry.requestId).toBe("original");
});
it("starts a new retry identity for a different action or room", () => {
  const pending = gameCommandRetry(null, room.id, 4, "READY", { ready: true }, () => "original");
  expect(
    gameCommandRetry(pending, room.id, 5, "READY", { ready: false }, () => "next").requestId,
  ).toBe("next");
  expect(
    gameCommandRetry(pending, "other", 5, "READY", { ready: true }, () => "other-room").requestId,
  ).toBe("other-room");
});
it("rejects old-room updates and never rolls back the selected room version", () => {
  expect(acceptGameRoom(room, { ...room, id: "old-room", version: 99 }, room.id)).toBe(room);
  expect(acceptGameRoom(room, { ...room, version: 3 }, room.id)).toBe(room);
  expect(acceptGameRoom(room, { ...room, version: 5 }, room.id)?.version).toBe(5);
  expect(acceptGameRoom(null, room, undefined)).toBeNull();
});

it("joining a private room retries the same request and replaces it if the invitation changes", () => {
  const pending = gameCommandRetry(null, room.id, 0, "JOIN", { token: "first" }, () => "join-id");
  expect(gameCommandRetry(pending, room.id, 0, "JOIN", { token: "first" }, () => "wrong")).toBe(
    pending,
  );
  expect(
    gameCommandRetry(pending, room.id, 0, "JOIN", { token: "second" }, () => "new-invite")
      .requestId,
  ).toBe("new-invite");
});
