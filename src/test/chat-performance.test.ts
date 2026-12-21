import { describe, expect, it, vi } from "vitest";
import { chatPollDelay } from "@/lib/chat/sync-policy";
import { readNewMessages } from "@/lib/chat/sync-history";
import { chatDoorbell } from "@/lib/chat/realtime-events";
import { mergeMessages } from "@/lib/chat/merge-messages";
import type { ChatMessage } from "@/lib/chat/chat.functions";

const row = (seq: number): ChatMessage => ({
  id: `message-${seq}`,
  seq,
  clientMessageId: `retry-${seq}`,
  senderUserId: "alice",
  senderGuestId: null,
  senderName: "Alice",
  senderAvatarUrl: null,
  body: "hello",
  kind: "text",
  replyToId: null,
  createdAt: "2026-12-03",
  editedAt: null,
  deletedAt: null,
  reactions: [],
});
describe("chat performance and reliable catch-up", () => {
  it("drains a 125-message burst without waiting for another interval", async () => {
    const rows = Array.from({ length: 125 }, (_, i) => row(i + 6));
    const fetch = vi.fn(async (after: number) => rows.filter((r) => r.seq > after).slice(0, 50));
    const result = await readNewMessages(fetch, 5);
    expect(result.map((r) => r.seq)).toEqual(Array.from({ length: 125 }, (_, i) => i + 6));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls.map(([cursor]) => cursor)).toEqual([5, 55, 105]);
  });
  it("does not spin forever on a non-advancing page", async () => {
    const fetch = vi.fn(async () => Array.from({ length: 50 }, () => row(5)));
    await readNewMessages(fetch, 5);
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("keeps fast fallback without evidence and restores it after event silence", () => {
    expect(chatPollDelay(true, 0, 0, 100000)).toBe(1000);
    expect(chatPollDelay(true, 0, 100000, 110000)).toBe(15000);
    expect(chatPollDelay(true, 0, 100000, 160001)).toBe(1000);
    expect(chatPollDelay(false, 0, 0, 100000)).toBe(15000);
    expect(chatPollDelay(true, 8, 0, 100000)).toBe(30000);
  });
  it("includes request time in the visible cadence without spinning or weakening backoff", () => {
    expect(chatPollDelay(true, 0, 0, 100000, 600)).toBe(400);
    expect(chatPollDelay(true, 0, 0, 100000, 2000)).toBe(250);
    expect(chatPollDelay(true, 0, 0, 100000, -500)).toBe(1000);
    expect(chatPollDelay(false, 0, 0, 100000, 600)).toBe(15000);
    expect(chatPollDelay(true, 0, 100000, 110000, 600)).toBe(15000);
    expect(chatPollDelay(true, 1, 0, 100000, 600)).toBe(2000);
  });
  it("preserves list and row identity for repeated equivalent authorized reads", () => {
    const first = row(1);
    const history = [first, row(2)];
    expect(mergeMessages(history, [{ ...first, reactions: [] }])).toBe(history);
    const updated = mergeMessages(history, [
      { ...row(2), body: "edited", reactions: [{ emoji: "❤️", count: 1, mine: false }] },
    ]);
    expect(updated).not.toBe(history);
    expect(updated[0]).toBe(first);
    expect(updated[1]?.body).toBe("edited");
    expect(updated[1]?.reactions[0]?.count).toBe(1);
  });
  it("does not preserve an optimistic state when the persisted ID is unchanged", () => {
    const pending = { ...row(1), state: "pending" };
    expect(
      mergeMessages<ChatMessage & { state?: string }>([pending], [row(1)])[0]?.state,
    ).toBeUndefined();
  });
  it("validates both direct and provider-wrapped doorbells without trusting content", () => {
    const event = { id: "10000000-0000-4000-8000-000000000001", seq: 5, op: "insert" };
    expect(chatDoorbell("message", event)).toEqual(event);
    expect(chatDoorbell("message", { payload: event })).toEqual(event);
    expect(chatDoorbell("message", { ...event, seq: Infinity })).toBeNull();
    expect(chatDoorbell("message", { ...event, seq: -1 })).toBeNull();
    expect(chatDoorbell("message", { payload: { body: "not authoritative" } })).toBeNull();
  });
  it("does not rebuild a large list after an empty cursor read", () => {
    const history = Array.from({ length: 10000 }, (_, i) => row(i + 1));
    expect(mergeMessages(history, [])).toBe(history);
  });
  it("merges large loaded histories and acknowledgments without duplicates", () => {
    const history = Array.from({ length: 10000 }, (_, i) => row(i + 1));
    const optimistic = { ...row(10001), id: "local", seq: Number.MAX_SAFE_INTEGER };
    const merged = mergeMessages([...history, optimistic], [row(10001), row(9999)]);
    expect(merged).toHaveLength(10001);
    expect(merged.at(-1)?.id).toBe("message-10001");
  });
});
