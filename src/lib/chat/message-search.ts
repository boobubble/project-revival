import { z } from "zod";

export const messageSearchInput = z.object({
  target: z
    .object({ roomId: z.string().uuid().nullable(), conversationId: z.string().uuid().nullable() })
    .refine((t) => (t.roomId === null) !== (t.conversationId === null), "Choose one conversation"),
  query: z.string().trim().min(1).max(100),
  beforeSeq: z.number().int().positive().nullable().default(null),
});
export const SEARCH_PAGE_SIZE = 25;
export const SEARCH_MAX_PAGES = 20;
export type SearchableMessage = { seq: number; body: string | null; deleted_at: string | null };

// Search only rows returned by V5; every page rechecks current access and blocks.
// A continuation prevents an empty 500-row scan from pretending history is exhausted.
export async function searchAuthorizedHistory<T extends SearchableMessage>(
  read: (beforeSeq: number | null) => Promise<T[]>,
  query: string,
  beforeSeq: number | null,
): Promise<{ rows: T[]; nextBeforeSeq: number | null; scanned: number }> {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle || needle.length > 100) throw new Error("Invalid search");
  const rows: T[] = [];
  let cursor = beforeSeq;
  let scanned = 0;
  for (let page = 0; page < SEARCH_MAX_PAGES; page++) {
    const messages = await read(cursor);
    scanned += messages.length;
    rows.push(
      ...messages.filter((m) => !m.deleted_at && m.body?.toLocaleLowerCase().includes(needle)),
    );
    const oldest = messages.reduce<number | null>(
      (min, m) => (min === null ? m.seq : Math.min(min, m.seq)),
      null,
    );
    if (messages.length < SEARCH_PAGE_SIZE)
      return { rows: rows.sort((a, b) => b.seq - a.seq), nextBeforeSeq: null, scanned };
    if (oldest === null || (cursor !== null && oldest >= cursor))
      throw new Error("History did not advance");
    cursor = oldest;
    if (rows.length >= SEARCH_PAGE_SIZE) break;
  }
  return { rows: rows.sort((a, b) => b.seq - a.seq), nextBeforeSeq: cursor, scanned };
}
