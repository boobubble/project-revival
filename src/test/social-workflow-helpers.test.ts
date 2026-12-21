import { describe, expect, it, vi } from "vitest";
import { isoDateTime, localDateTime, shareEntry } from "@/lib/social/workflows";
import { adminDraftSchema } from "@/lib/social/admin-workflows";

describe("workflow input and share failures", () => {
  it("rejects invalid competition dates without throwing", () => {
    expect(isoDateTime("invalid")).toBeNull();
    expect(localDateTime("invalid")).toBe("");
    expect(isoDateTime("2026-12-03T04:00:00Z")).toBe("2026-12-03T04:00:00.000Z");
  });
  it("acknowledges copying only after the clipboard write succeeds", async () => {
    const copy = vi.fn().mockRejectedValue(new Error("Denied"));
    expect((await shareEntry("https://example.com/post", "Post", { copy }))?.ok).toBe(false);
    copy.mockResolvedValue(undefined);
    expect((await shareEntry("https://example.com/post", "Post", { copy }))?.ok).toBe(true);
  });
  it("does not mislabel a canceled native share as successful", async () => {
    const error = new Error("Canceled");
    error.name = "AbortError";
    expect(
      await shareEntry("https://example.com/post", "Post", {
        share: vi.fn().mockRejectedValue(error),
      }),
    ).toBeNull();
  });
  it("rejects invalid users before a role or membership request", () => {
    expect(
      adminDraftSchema.safeParse({
        action: "add-member",
        roomId: "11111111-1111-4111-8111-111111111111",
        userId: "bad",
        role: "member",
      }).success,
    ).toBe(false);
    expect(
      adminDraftSchema.safeParse({
        action: "role",
        userId: "bad",
        role: "admin",
        operation: "grant",
        requestId: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(false);
  });
});
