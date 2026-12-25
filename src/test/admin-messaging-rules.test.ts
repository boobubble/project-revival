import { it, expect } from "vitest";
import { messagingChangesSchema, messagingPageSchema } from "@/lib/social/admin-messaging";
const change = {
  target_type: "guest",
  target_id: "11111111-1111-4111-8111-111111111111",
  version: 0,
  lobby_allowed: false,
  dm_allowed: true,
  reason: "independent",
};
it("accepts independent lobby/DM permissions for both identity types", () => {
  for (const type of ["user", "guest"])
    for (const lobby of [true, false])
      for (const dm of [true, false])
        expect(
          messagingChangesSchema.safeParse([
            { ...change, target_type: type, lobby_allowed: lobby, dm_allowed: dm },
          ]).success,
        ).toBe(true);
});
it("rejects invalid targets, stale negative versions, duplicates and oversized bulk requests", () => {
  for (const rows of [
    [],
    [change, change],
    [{ ...change, version: -1 }],
    [{ ...change, target_id: "forged" }],
    [{ ...change, reason: "x".repeat(501) }],
    Array.from({ length: 31 }, (_, i) => ({
      ...change,
      target_id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
    })),
  ])
    expect(messagingChangesSchema.safeParse(rows).success).toBe(false);
});
it("limits permission search and pagination", () => {
  expect(messagingPageSchema.safeParse({ search: "x".repeat(101) }).success).toBe(false);
  expect(messagingPageSchema.safeParse({ page: -1 }).success).toBe(false);
  expect(messagingPageSchema.safeParse({ type: "all", page: 0, search: "guest" }).success).toBe(
    true,
  );
});
