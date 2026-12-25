// Client-safe: merges fetched/sent messages into the visible list without duplicates.
import { chatPollDelay } from "./sync-policy";

export type Mergeable = {
  id: string;
  seq: number;
  clientMessageId: string;
  senderUserId?: string | null;
  senderGuestId?: string | null;
  state?: "pending" | "failed" | string;
};

// Messages are serializable DTOs. Compare nested reaction/attachment values too:
// repeated authorized reads must not churn rows, but edits must never be ignored.
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => sameValue(value, b[index]))
    );
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]))
  );
}

export function mergeMessages<T extends Mergeable>(current: T[], incoming: T[]): T[] {
  if (!incoming.length) return current;
  const byId = new Map<string, T>();
  const byRetry = new Map<string, string>();
  let changed = false;
  const retryKey = (m: T) => JSON.stringify([m.senderUserId, m.senderGuestId, m.clientMessageId]);
  for (const m of current) {
    byId.set(m.id, m);
    byRetry.set(retryKey(m), m.id);
  }
  for (const m of incoming) {
    // A server copy replaces the optimistic copy that shares its client id.
    const retry = retryKey(m);
    const previous = byRetry.get(retry);
    // A delayed retry/pending update must never replace an already saved row.
    const saved = previous ? byId.get(previous) : undefined;
    if (m.state && saved && !saved.state) continue;
    if (previous && previous !== m.id) {
      byId.delete(previous);
      changed = true;
    }
    byRetry.set(retry, m.id);
    if (!sameValue(byId.get(m.id), m)) {
      byId.set(m.id, m);
      changed = true;
    }
  }
  if (!changed) return current;
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

export function nextPollDelay(visible: boolean, failures: number): number {
  return chatPollDelay(visible, failures, 0, 0);
}
