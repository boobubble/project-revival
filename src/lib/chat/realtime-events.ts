// Realtime is a doorbell, never an authorization or message-data source.
// Only approved V5 envelopes trigger an authorized server refresh.
export function chatDoorbell(
  event: "message" | "reaction" | "dm_unread",
  payload: unknown,
): Record<string, unknown> | null {
  if (typeof payload !== "object" || payload === null) return null;
  const outer = payload as Record<string, unknown>;
  // realtime.send may arrive wrapped in its Broadcast envelope.
  const nested = outer["payload"];
  const p =
    typeof nested === "object" && nested !== null ? (nested as Record<string, unknown>) : outer;
  const uuid = (v: unknown) =>
    typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  if (event === "reaction") return uuid(p["message_id"]) ? p : null;
  const seq = p["seq"];
  const validSeq = typeof seq === "number" && Number.isSafeInteger(seq) && seq > 0;
  if (event === "dm_unread") return uuid(p["conversation_id"]) && validSeq ? p : null;
  return uuid(p["id"]) && validSeq && ["insert", "update"].includes(String(p["op"])) ? p : null;
}

export function isChatDoorbell(event: "message" | "reaction" | "dm_unread", payload: unknown) {
  return chatDoorbell(event, payload) !== null;
}
