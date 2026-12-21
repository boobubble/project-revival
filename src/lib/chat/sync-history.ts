import type { ChatMessage } from "./chat.functions";

// Drain forward pages immediately after reconnect/bursts, rather than waiting
// for another polling interval per 50 messages. Do not advance past a gap.
export async function readNewMessages(
  fetchPage: (afterSeq: number) => Promise<ChatMessage[]>,
  afterSeq: number,
): Promise<ChatMessage[]> {
  const rows: ChatMessage[] = [];
  let cursor = afterSeq;
  while (true) {
    const page = await fetchPage(cursor);
    rows.push(...page);
    const newest = page.reduce((max, row) => Math.max(max, row.seq), cursor);
    if (page.length < 50 || newest <= cursor) break;
    cursor = newest;
  }
  return rows;
}

// Reconcile the full loaded range, not just the newest 50 rows. This also catches
// inserts skipped by a limited newest-page response during a busy interval.
export async function readLoadedHistory(
  fetchPage: (beforeSeq: number | null) => Promise<ChatMessage[]>,
  oldestLoadedSeq: number | null,
): Promise<ChatMessage[]> {
  const rows: ChatMessage[] = [];
  let beforeSeq: number | null = null;
  while (true) {
    const page = await fetchPage(beforeSeq);
    rows.push(...page);
    const oldest = page.reduce((min, row) => Math.min(min, row.seq), Infinity);
    if (
      page.length < 50 ||
      oldestLoadedSeq === null ||
      oldest <= oldestLoadedSeq ||
      !Number.isFinite(oldest) ||
      (beforeSeq !== null && oldest >= beforeSeq)
    )
      break;
    beforeSeq = oldest;
  }
  return rows.sort((a, b) => a.seq - b.seq);
}
