import type { RealtimeChannel } from "@supabase/supabase-js";
import { isChatDoorbell } from "@/lib/chat/realtime-events";

// Existing private-topic authorization applies. This is a wake-up hint only:
// receivers must still read the row through the authorized V5 server functions.
export async function publishPersistedHint(
  channel: Pick<RealtimeChannel, "state" | "send"> | null,
  row: { id: string; seq: number },
): Promise<void> {
  const payload = { id: row.id, seq: row.seq, op: "insert" };
  if (channel?.state !== "joined" || !isChatDoorbell("message", payload)) return;
  try {
    await channel.send({ type: "broadcast", event: "message", payload });
  } catch {
    // Transport failures cannot undo a successful database acknowledgment.
    // The existing database doorbell and polling/reconnect recovery remain.
  }
}
