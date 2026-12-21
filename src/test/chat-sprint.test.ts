import { describe, expect, it, vi } from "vitest";
import { insertComposerEmoji, COMPOSER_EMOJI } from "@/lib/chat/composer-emoji";
import { messageSearchInput, searchAuthorizedHistory } from "@/lib/chat/message-search";
import { postgresMessageId } from "@/lib/chat/postgres-wakeup";
import { attachmentKind, attachmentLabel, validateAttachment } from "@/lib/chat/attachments";

const roomId = "10000000-0000-4000-8000-000000000001";
const id = "10000000-0000-4000-8000-000000000002";
const target = { roomId, conversationId: null };
const row = (seq: number, body = "hello") => ({ seq, body, deleted_at: null as string | null });

describe("composer emoji", () => {
  it("inserts at the cursor instead of appending", () => {
    expect(insertComposerEmoji("hello world", "😀", 6, 6)).toEqual({
      text: "hello 😀world",
      cursor: 8,
      inserted: true,
    });
  });
  it("replaces the selected range", () => {
    expect(insertComposerEmoji("hello world", "❤️", 6, 11)).toEqual({
      text: "hello ❤️",
      cursor: 8,
      inserted: true,
    });
  });
  it("retains the 2000-character message limit without splitting emoji", () => {
    expect(insertComposerEmoji("a".repeat(1998), "😀", 1998, 1998).text.length).toBe(2000);
    expect(insertComposerEmoji("a".repeat(1999), "😀", 1999, 1999).inserted).toBe(false);
  });
  it("includes the requested curated emoji", () => {
    expect(COMPOSER_EMOJI).toContain("😀");
    expect(COMPOSER_EMOJI).toContain("💎");
  });
});

describe("V5-authorized history search", () => {
  it("matches literal percent/underscore text and excludes removed messages", async () => {
    const read = vi.fn(async () => [
      row(1, "100%_done"),
      row(2, "100anythingdone"),
      { ...row(3, "100%_done"), deleted_at: "2026-12-13" },
    ]);
    expect((await searchAuthorizedHistory(read, "%_", null)).rows.map((m) => m.seq)).toEqual([1]);
  });
  it("searches beyond the latest page and returns descending results", async () => {
    const read = vi.fn(async (before: number | null) =>
      before === null
        ? Array.from({ length: 25 }, (_, i) => row(i + 26, "other"))
        : [row(2, "Hello"), row(1, "hello")],
    );
    const result = await searchAuthorizedHistory(read, "HELLO", null);
    expect(result.rows.map((m) => m.seq)).toEqual([2, 1]);
    expect(read.mock.calls).toEqual([[null], [26]]);
    expect(result.nextBeforeSeq).toBeNull();
  });
  it("bounds each search to 500 rows with an explicit older-history continuation", async () => {
    const read = vi.fn(async (before: number | null) =>
      Array.from({ length: 25 }, (_, i) => row((before ?? 1001) - 25 + i, "other")),
    );
    const result = await searchAuthorizedHistory(read, "needle", null);
    expect(read).toHaveBeenCalledTimes(20);
    expect(result.scanned).toBe(500);
    expect(result.nextBeforeSeq).toBe(501);
    const older = await searchAuthorizedHistory(
      async () => [row(500, "needle")],
      "needle",
      result.nextBeforeSeq,
    );
    expect(older.rows.map((m) => m.seq)).toEqual([500]);
  });
  it("stops after 25 matches without skipping matches in a page", async () => {
    const read = vi.fn(async () => Array.from({ length: 25 }, (_, i) => row(i + 1)));
    const result = await searchAuthorizedHistory(read, "hello", null);
    expect(result.rows).toHaveLength(25);
    expect(result.nextBeforeSeq).toBe(1);
    expect(read).toHaveBeenCalledOnce();
  });
  it("fails closed when a later authorized page rejects access", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(Array.from({ length: 25 }, (_, i) => row(i + 26)))
      .mockRejectedValueOnce(new Error("forbidden"));
    await expect(searchAuthorizedHistory(read, "missing", null)).rejects.toThrow("forbidden");
  });
  it("requires one room or DM and limits the query to 100 characters", () => {
    expect(messageSearchInput.safeParse({ target, query: "a".repeat(100) }).success).toBe(true);
    expect(messageSearchInput.safeParse({ target, query: "a".repeat(101) }).success).toBe(false);
    expect(
      messageSearchInput.safeParse({ target: { roomId, conversationId: id }, query: "hi" }).success,
    ).toBe(false);
    expect(
      messageSearchInput.safeParse({ target: { roomId: null, conversationId: null }, query: "hi" })
        .success,
    ).toBe(false);
  });
});

describe("scoped CDC hints", () => {
  it("accepts INSERT and UPDATE IDs for only the current room", () => {
    for (const event of ["INSERT", "UPDATE"])
      expect(
        postgresMessageId(
          event,
          { id, room_id: roomId, conversation_id: null, body: "untrusted" },
          target,
        ),
      ).toBe(id);
    expect(
      postgresMessageId("INSERT", { id, room_id: id, conversation_id: null }, target),
    ).toBeNull();
  });
  it("ignores DELETE, malformed IDs and another DM", () => {
    expect(
      postgresMessageId("DELETE", { id, room_id: roomId, conversation_id: null }, target),
    ).toBeNull();
    expect(
      postgresMessageId(
        "INSERT",
        { id: "invalid", room_id: roomId, conversation_id: null },
        target,
      ),
    ).toBeNull();
    expect(
      postgresMessageId(
        "INSERT",
        { id, room_id: null, conversation_id: roomId },
        { roomId: null, conversationId: id },
      ),
    ).toBeNull();
  });
});

describe("broader attachment presentation without bypassing V5", () => {
  it("derives video, audio and document kinds from MIME", () => {
    expect(attachmentKind("video/mp4")).toBe("video");
    expect(attachmentKind("audio/mpeg")).toBe("audio");
    expect(attachmentKind("application/pdf")).toBe("file");
    expect(attachmentLabel("application/pdf")).toBe("PDF document");
  });
  it("accepts the expanded non-image V5 types and still rejects unsupported ones", () => {
    for (const mime of ["video/mp4", "audio/mpeg", "application/pdf"])
      expect(validateAttachment(mime, 100)).toBeNull();
    expect(validateAttachment("text/plain", 100)).not.toBeNull();
  });
});
