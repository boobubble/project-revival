const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function postgresMessageId(
  event: string,
  value: unknown,
  target: { roomId: string | null; conversationId: string | null },
): string | null {
  if ((event !== "INSERT" && event !== "UPDATE") || !value || typeof value !== "object")
    return null;
  const row = value as Record<string, unknown>;
  if (typeof row["id"] !== "string" || !uuid.test(row["id"])) return null;
  if (row["room_id"] !== target.roomId || row["conversation_id"] !== target.conversationId)
    return null;
  return row["id"]; // Never merge payload content or use its cursor as persistence evidence.
}
