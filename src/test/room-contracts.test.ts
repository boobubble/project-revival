import { describe, expect, it } from "vitest";
import { roomActionSchema } from "@/lib/chat/room-contracts";
import { actionSchema, canPerformAction } from "@/lib/social/contracts";
import { unavailableLiveMedia } from "@/lib/social/provider-contracts";
const id = "10000000-0000-4000-8000-000000000001";
describe("room and community boundaries", () => {
  it("requires an existing member target for ownership transfer", () => {
    expect(
      roomActionSchema.safeParse({ action: "transfer", roomId: id, requestId: id }).success,
    ).toBe(false);
  });
  it("rejects client-supplied room ownership and settings", () => {
    expect(
      roomActionSchema.safeParse({
        action: "edit",
        roomId: id,
        requestId: id,
        name: "Room",
        description: "",
        topic: "",
        ownerId: id,
        allowGuests: true,
      }).success,
    ).toBe(false);
  });
  it("requires both competition times", () => {
    expect(
      actionSchema.safeParse({
        action: "create",
        kind: "competition",
        body: "Rules",
        requestId: id,
      }).success,
    ).toBe(false);
  });
  it("rejects invented community roles", () => {
    expect(
      actionSchema.safeParse({
        action: "member-role",
        id,
        targetUserId: id,
        role: "admin",
        requestId: id,
      }).success,
    ).toBe(false);
  });
  it("does not allow ordinary users to configure features", () => {
    expect(canPerformAction("configure", false)).toBe(false);
  });
  it("rejects unknown preference keys", () => {
    expect(
      actionSchema.safeParse({ action: "preferences", preferences: { admin: true }, requestId: id })
        .success,
    ).toBe(false);
  });
});
