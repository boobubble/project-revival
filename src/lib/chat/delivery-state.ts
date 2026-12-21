export type DeliveryState = {
  recipientCount: number;
  deviceCount: number;
  readCount: number;
  serverAccepted?: boolean;
};
export function parseDeliveryStates(value: unknown): Record<string, DeliveryState> {
  const result: Record<string, DeliveryState> = {};
  if (!Array.isArray(value)) return result;
  for (const row of value) {
    if (!row || typeof row !== "object" || typeof row.message_id !== "string") continue;
    const counts = [row.recipient_count, row.device_count, row.read_count].map(Number);
    if (counts.some((count) => !Number.isSafeInteger(count) || count < 0)) continue;
    result[row.message_id] = {
      recipientCount: counts[0]!,
      deviceCount: counts[1]!,
      readCount: counts[2]!,
    };
  }
  return result;
}

export function deliveryLabel(state: DeliveryState | undefined, group: boolean): string {
  if (state?.readCount) return group ? `Read by ${state.readCount} members` : "Read";
  if (state?.recipientCount)
    return group ? `Received by ${state.recipientCount} members` : "Received on recipient device";
  return state?.serverAccepted ? "Server accepted" : "Saved";
}
