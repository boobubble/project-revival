import { describe, expect, it } from "vitest";

import { chatErrorMessage } from "@/lib/chat/chat-errors";
import { isChatDoorbell } from "@/lib/chat/realtime-events";
import { mergeMessages, nextPollDelay } from "@/lib/chat/merge-messages";

const m = (id: string, seq: number, clientMessageId: string) => ({ id, seq, clientMessageId });

describe("chat message merging", () => {
  it("does not merge different senders who use the same retry identifier", () => {
    const alice = {
      ...m("alice-message", 1, "same-key"),
      senderUserId: "alice",
      senderGuestId: null,
    };
    const bob = { ...m("bob-message", 2, "same-key"), senderUserId: "bob", senderGuestId: null };
    expect(mergeMessages([alice], [bob]).map((message) => message.id)).toEqual([
      "alice-message",
      "bob-message",
    ]);
  });
  it("replaces the pending copy with the server copy instead of duplicating it", () => {
    const merged = mergeMessages(
      [m("local-a", Number.MAX_SAFE_INTEGER, "a")],
      [m("srv-1", 10, "a")],
    );
    expect(merged.map((x) => x.id)).toEqual(["srv-1"]);
  });

  it("never replaces an acknowledged message with a delayed optimistic retry", () => {
    const saved = { ...m("server", 7, "retry"), senderUserId: "alice" };
    const pending = { ...saved, id: "local", seq: Number.MAX_SAFE_INTEGER, state: "pending" };
    expect(mergeMessages([saved], [pending])).toEqual([saved]);
    expect(mergeMessages([pending], [saved, saved])).toEqual([saved]);
  });

  it("ignores a message delivered twice by polling", () => {
    const once = mergeMessages([], [m("srv-1", 1, "a"), m("srv-2", 2, "b")]);
    expect(mergeMessages(once, [m("srv-2", 2, "b")])).toHaveLength(2);
  });

  it("keeps messages in send order", () => {
    expect(mergeMessages([m("x", 5, "x")], [m("y", 3, "y")]).map((x) => x.seq)).toEqual([3, 5]);
  });
});

describe("polling cadence", () => {
  it("polls every 1 s while visible and 15 s while hidden", () => {
    expect(nextPollDelay(true, 0)).toBe(1000);
    expect(nextPollDelay(false, 0)).toBe(15000);
  });

  it("backs off after failures, capped at 30 s", () => {
    expect(nextPollDelay(true, 1)).toBe(2000);
    expect(nextPollDelay(true, 10)).toBe(30000);
  });
});

describe("chat error messages", () => {
  it("explains rate limits and hides raw database text", () => {
    expect(chatErrorMessage("rate_limited")).toMatch(/too fast|bit fast/);
    expect(chatErrorMessage("some internal sql error")).toBe(
      "Something went wrong. Please try again.",
    );
  });
});

// Approved events contain only identifiers and sequence numbers; reject data-shaped broadcasts.
describe("V5 doorbells", () => {
  it("accepts the approved message event and rejects content-only payloads", () => {
    expect(
      isChatDoorbell("message", {
        id: "11111111-1111-4111-8111-111111111111",
        seq: 3,
        op: "insert",
      }),
    ).toBe(true);
    expect(isChatDoorbell("message", { body: "untrusted message" })).toBe(false);
  });
  it("accepts reactions only with a valid message identifier", () => {
    expect(isChatDoorbell("reaction", { message_id: "11111111-1111-4111-8111-111111111111" })).toBe(
      true,
    );
    expect(isChatDoorbell("reaction", { message_id: "invalid" })).toBe(false);
  });
});
