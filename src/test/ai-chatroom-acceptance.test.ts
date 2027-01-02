// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const sql = readFileSync("docs/ai-chatroom/AI_ROOM_PREPARED.sql", "utf8");
const inventory = readFileSync("docs/ai-chatroom/acceptance/INVENTORY.md", "utf8");
const procedure = readFileSync("docs/ai-chatroom/acceptance/PROCEDURE.md", "utf8");
const fixture = JSON.parse(readFileSync("docs/ai-chatroom/acceptance/FIXTURES.json", "utf8")) as {
  maximumRequestsIncludingFailures: number;
  extraSlots: number;
  cases: {
    caseId: string;
    provider: string;
    expectedLanguage: string;
    expectedPersonality: string;
  }[];
  rooms: { name: string; visibility: string; purpose: string }[];
};
describe("review-only isolated acceptance package", () => {
  it("inventories every prepared function and trigger", () => {
    const functions = [...sql.matchAll(/CREATE FUNCTION ([\w.]+)\(/g)].map((m) => m[1]!);
    const triggers = [...sql.matchAll(/CREATE TRIGGER (\w+)/g)].map((m) => m[1]!);
    expect(functions).toHaveLength(13);
    expect(triggers).toHaveLength(4);
    for (const name of [...functions, ...triggers]) expect(inventory).toContain(name);
  });
  it("bounds attempted calls including negative cases and both provider groups", () => {
    expect(fixture.cases).toHaveLength(40);
    expect(new Set(fixture.cases.map((c) => c.caseId)).size).toBe(40);
    expect(fixture.cases.length + fixture.extraSlots).toBe(
      fixture.maximumRequestsIncludingFailures,
    );
    expect(fixture.maximumRequestsIncludingFailures).toBe(48);
    for (const provider of ["openai", "scalemax"]) {
      const group = fixture.cases.filter((c) => c.provider === provider);
      expect(group).toHaveLength(20);
      for (const language of ["Hindi", "English", "Hinglish"])
        expect(group.some((c) => c.expectedLanguage === language)).toBe(true);
      for (const personality of ["Funny", "Helpful", "Shy"])
        expect(group.some((c) => c.expectedPersonality === personality)).toBe(true);
    }
  });
  it("keeps private rooms negative-only and rejects live binding in the runbook", () => {
    expect(fixture.rooms.filter((room) => room.visibility === "public")).toHaveLength(2);
    expect(fixture.rooms.find((room) => room.visibility === "private")?.purpose).toContain(
      "Never enable",
    );
    expect(procedure).toContain("eryvhdthinvdhsbmvwyj");
    expect(procedure).toContain("VITE_YAARZO_INSTALLATION_MODE=independent");
    expect(procedure).toContain("Do not reuse the production Supabase service key");
  });
});
