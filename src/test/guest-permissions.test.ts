import { describe, expect, it } from "vitest";
import { chatErrorMessage, GUEST_RESTRICTED } from "@/lib/chat/chat-errors";

describe("guest restrictions", () => {
  it("answers every account-only attempt with the agreed message", () => {
    expect(GUEST_RESTRICTED).toBe("Create an account or log in to use this feature.");
    expect(chatErrorMessage("guests_cannot")).toBe(GUEST_RESTRICTED);
    expect(chatErrorMessage("guests_cannot_attach")).toBe(GUEST_RESTRICTED);
  });
});
