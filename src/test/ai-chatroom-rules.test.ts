import { describe, it, expect } from "vitest";
import { AI_ROOM_PROFILES } from "@/lib/ai-chatroom/profiles";
import {
  roomProfileSchema,
  roomSettingsSchema,
  defaultRoomSettings,
  detectRoomLanguage,
  selectRoomReply,
  latencyPercentiles,
  disclosedAiName,
} from "@/lib/ai-chatroom/contracts";
describe("AI room pool and human-first selection", () => {
  it("creates exactly 50 distinct disclosed profiles with 20 female and 30 male", () => {
    expect(AI_ROOM_PROFILES).toHaveLength(50);
    expect(AI_ROOM_PROFILES.filter((p) => p.gender === "female")).toHaveLength(20);
    expect(AI_ROOM_PROFILES.filter((p) => p.gender === "male")).toHaveLength(30);
    for (const key of ["id", "name", "bio", "style", "interests"] as const)
      expect(new Set(AI_ROOM_PROFILES.map((p) => p[key])).size).toBe(50);
    for (const p of AI_ROOM_PROFILES) {
      expect(roomProfileSchema.safeParse(p).success).toBe(true);
      expect(p.bio).toContain("AI-operated");
      expect(disclosedAiName(p.name + " · AI")).toBe(true);
    }
  });
  it("starts off and limits concurrent AI presence to 30", () => {
    expect(defaultRoomSettings.enabled).toBe(false);
    expect(defaultRoomSettings.maxOnline).toBe(30);
    expect(roomSettingsSchema.safeParse({ ...defaultRoomSettings, maxOnline: 31 }).success).toBe(
      false,
    );
  });
  it.each([
    ["आप कैसे हैं?", "Hindi"],
    ["How are you?", "English"],
    ["tum kaise ho yaar?", "Hinglish"],
  ])("detects %s", (text, language) => expect(detectRoomLanguage(text)).toBe(language));
  it("changes languages immediately while allowing optional override", () => {
    expect(["hello", "kya hua?", "क्या हुआ?"].map((s) => detectRoomLanguage(s))).toEqual([
      "English",
      "Hinglish",
      "Hindi",
    ]);
    expect(detectRoomLanguage("hello", "Hindi")).toBe("Hindi");
  });
  it("selects direct questions and names but filters noise and most chatter", () => {
    expect(selectRoomReply("Aarohi Sharma tell me about books", ["Aarohi Sharma"], 0.9)).toBe(
      "direct",
    );
    expect(selectRoomReply("What is a good film?", [], 0.9)).toBe("direct");
    expect(selectRoomReply("just chatting", [], 0.9)).toBeNull();
    expect(selectRoomReply("just chatting", [], 0.05)).toBe("conversation");
    expect(selectRoomReply("https://example.org", [], 0)).toBeNull();
  });
  it("retains stable personality across language switches", () => {
    const p = AI_ROOM_PROFILES[0]!;
    const before = p.personality;
    ["hi", "kya", "क्या"].forEach((s) => detectRoomLanguage(s, p.language));
    expect(p.personality).toBe(before);
  });
  it("reports measured p50/p95 and no fabricated empty samples", () => {
    expect(latencyPercentiles([])).toEqual({ p50: null, p95: null });
    expect(latencyPercentiles([100, 200, 300, 400, 500])).toEqual({ p50: 300, p95: 500 });
  });
});
