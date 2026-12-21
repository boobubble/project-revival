// A successful subscription alone does not prove database doorbell delivery.
// Keep fallback until a validated persisted-message event arrives.
export const CHAT_VISIBLE_POLL_MS = 1000;

export function chatPollDelay(
  visible: boolean,
  failures: number,
  lastDoorbell: number,
  now: number,
  requestDuration = 0,
) {
  const healthy = lastDoorbell > 0 && now - lastDoorbell < 60000;
  const base = !visible || healthy ? 15000 : CHAT_VISIBLE_POLL_MS;
  if (failures > 0) return Math.min(30000, base * 2 ** failures);
  // Schedule the unproven visible fallback from request start, not completion.
  // Slow reads still get a breathing interval; hidden/proven channels stay cheap.
  return visible && !healthy ? Math.max(250, base - Math.max(0, requestDuration)) : base;
}

export const CHAT_RECONCILE_MS = 60000;
export const CHAT_RECEIPTS_MS = 10000;
export const CHAT_EVENT_BATCH_MS = 40;
