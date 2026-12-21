import { describe, it, expect } from "vitest";
import { commandSchema, gameNames, gameTypes, roomSchema } from "@/lib/games/contracts";
describe("Yaarzo game contracts", () => {
  it("includes exactly the four approved games", () => {
    expect(gameTypes).toEqual(["LUDO", "UNO", "MONOPOLY", "SNAKES_LADDERS"]);
    expect(Object.keys(gameNames)).toHaveLength(4);
  });
  it("requires actor-independent versioned commands and UUID retry keys", () => {
    expect(
      commandSchema.safeParse({ roomId: "bad", version: 0, type: "ACTION", requestId: "bad" })
        .success,
    ).toBe(false);
    expect(
      commandSchema.safeParse({
        roomId: "11111111-1111-4111-8111-111111111111",
        version: -1,
        type: "ACTION",
        requestId: "22222222-2222-4222-8222-222222222222",
      }).success,
    ).toBe(false);
    const p = commandSchema.parse({
      roomId: "11111111-1111-4111-8111-111111111111",
      version: 0,
      type: "ACTION",
      requestId: "22222222-2222-4222-8222-222222222222",
      playerId: "attacker",
    });
    expect(p).not.toHaveProperty("playerId");
  });
  it("rejects fabricated room data rather than showing sample scores", () => {
    expect(roomSchema.safeParse({ id: "demo", gameType: "CHESS" }).success).toBe(false);
  });
});
