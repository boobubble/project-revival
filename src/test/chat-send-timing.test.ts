import { describe, expect, it } from "vitest";
import { createSendTiming } from "@/lib/chat/send-timing";

describe("request-local chat stage timing", () => {
  it("reports measured stages without altering persistence results", async () => {
    let now = 0;
    const timing = createSendTiming(() => now);
    const row = { id: "persisted" };
    expect(await timing.measure("actor", async () => { now = 10; return "guest"; })).toBe("guest");
    expect(await timing.measure("persist", async () => { now = 35; return row; })).toBe(row);
    expect(timing.header()).toBe("actor;dur=10.0, persist;dur=25.0, chat;dur=35.0");
  });
  it("retains failure and timing instead of fabricating an acknowledgment", async () => {
    let now = 0;
    const timing = createSendTiming(() => now);
    await expect(timing.measure("persist", async () => { now = 7; throw new Error("rejected"); })).rejects.toThrow("rejected");
    expect(timing.header()).toBe("persist;dur=7.0, chat;dur=7.0");
  });
});