import { describe, expect, it, vi } from "vitest";
import { readLoadedHistory } from "@/lib/chat/sync-history";
import { acknowledgeMutation } from "@/lib/chat/mutation-ack";
import type { ChatMessage } from "@/lib/chat/chat.functions";

const message = (seq: number): ChatMessage => ({
  id: `message-${seq}`,
  seq,
  clientMessageId: `client-${seq}`,
  body: "original",
  senderUserId: "author",
  senderGuestId: null,
  senderName: "Author",
  senderAvatarUrl: null,
  kind: "text",
  replyToId: null,
  createdAt: "2026-12-02",
  editedAt: null,
  deletedAt: null,
  reactions: [],
});
describe("loaded history reconciliation", () => {
  it("refreshes edited, deleted and reacted messages beyond the newest 50", async () => {
    const rows = Array.from({ length: 120 }, (_, index) => message(index + 1));
    rows[0] = { ...message(1), body: null, deletedAt: "2026-12-02" };
    rows[1] = { ...message(2), body: "edited" };
    rows[2] = { ...message(3), reactions: [{ emoji: "❤️", count: 2, mine: false }] };
    const fetch = vi.fn(async (before: number | null) =>
      rows.filter((row) => before === null || row.seq < before).slice(-50),
    );
    const result = await readLoadedHistory(fetch, 1);
    expect(result).toHaveLength(120);
    expect(result.find((row) => row.seq === 1)?.deletedAt).toBe("2026-12-02");
    expect(result.find((row) => row.seq === 2)?.body).toBe("edited");
    expect(result.find((row) => row.seq === 3)?.reactions[0]?.count).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("fills a 120-message burst without skipping the middle", async () => {
    const rows = Array.from({ length: 125 }, (_, index) => message(index + 1));
    const result = await readLoadedHistory(
      async (before) => rows.filter((row) => before === null || row.seq < before).slice(-50),
      5,
    );
    expect(result.filter((row) => row.seq > 5).map((row) => row.seq)).toEqual(
      Array.from({ length: 120 }, (_, i) => i + 6),
    );
  });
});
describe("persisted message acknowledgment", () => {
  it("does not label a saved message failed when attachment enrichment fails", async () => {
    const saved = message(42);
    expect(
      await acknowledgeMutation(saved, async () => {
        throw new Error("Read unavailable");
      }),
    ).toBe(saved);
  });
});
