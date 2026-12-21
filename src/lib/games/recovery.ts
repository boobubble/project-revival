import type { GameRoom } from "./contracts";
export type PendingGameCommand = { fingerprint: string; requestId: string; version: number };
/** A lost acknowledgment followed by a newer live state is still the same send.
 * Preserve both retry identity and its original expected version until acknowledged. */
export function gameCommandRetry(
  pending: PendingGameCommand | null,
  roomId: string,
  version: number,
  type: string,
  extra: Record<string, unknown>,
  makeId: () => string,
): PendingGameCommand {
  const fingerprint = JSON.stringify({ roomId, type, extra });
  return pending?.fingerprint === fingerprint
    ? pending
    : { fingerprint, requestId: makeId(), version };
}
/** Updates may refresh only the selected room, and may never roll back a version. */
export function acceptGameRoom(
  current: GameRoom | null,
  incoming: GameRoom,
  selected: string | undefined,
): GameRoom | null {
  if (!selected || incoming.id !== selected) return current;
  if (current?.id === incoming.id && incoming.version < current.version) return current;
  return incoming;
}
