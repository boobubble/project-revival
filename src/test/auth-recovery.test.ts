import { describe, expect, it } from "vitest";
import { hasAuthCallbackError, isRecoveryCallback } from "@/lib/auth-recovery";
import { cn } from "@/lib/utils";

describe("recovery callback isolation", () => {
  it("recognizes recovery links", () => {
    expect(isRecoveryCallback("#type=recovery&access_token=test")).toBe(true);
  });
  it("does not treat signup or ordinary sessions as recovery", () => {
    expect(isRecoveryCallback("#type=signup&access_token=test")).toBe(false);
    expect(isRecoveryCallback("")).toBe(false);
  });
  it("rejects failed recovery callbacks", () => {
    expect(isRecoveryCallback("#type=recovery&error=access_denied")).toBe(false);
    expect(hasAuthCallbackError("#error_code=otp_expired", "")).toBe(true);
    expect(hasAuthCallbackError("", "?error=access_denied")).toBe(true);
    expect(hasAuthCallbackError("#type=signup", "")).toBe(false);
  });
});

describe("class name utility regression", () => {
  it("exports a callable cn that merges conditional classes", () => {
    expect(cn("p-2", null, false, "p-4", { hidden: true })).toBe("p-4 hidden");
  });
});
