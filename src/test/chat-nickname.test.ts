import { describe, expect, it } from "vitest";
import { nicknameSchema } from "@/lib/chat/nickname";

describe("editable member nickname", () => {
  it("accepts the two-character minimum", () => expect(nicknameSchema.parse(" Al ")).toBe("Al"));
  it("accepts the forty-character maximum", () => expect(nicknameSchema.parse("a".repeat(40))).toHaveLength(40));
  it("rejects names below two characters after trimming", () => expect(nicknameSchema.safeParse(" A ").success).toBe(false));
  it("rejects names beyond forty characters", () => expect(nicknameSchema.safeParse("a".repeat(41)).success).toBe(false));
});