export type ScrollSnapshot = {
  firstId: string | null;
  lastId: string | null;
  height: number;
  top: number;
  nearBottom: boolean;
};
export function resizedScrollPosition(previous: ScrollSnapshot, height: number): number {
  return previous.nearBottom ? height : previous.top;
}
export function nextScrollPosition(
  previous: ScrollSnapshot,
  next: { firstId: string | null; lastId: string | null; height: number; ownPending: boolean },
): number | null {
  if (previous.firstId === null) return next.height;
  if (next.firstId !== previous.firstId && next.lastId === previous.lastId)
    return previous.top + Math.max(0, next.height - previous.height);
  if (next.lastId !== previous.lastId && (previous.nearBottom || next.ownPending))
    return next.height;
  return null;
}
