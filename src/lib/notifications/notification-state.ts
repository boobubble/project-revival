// One account-scoped unread summary drives the tab icon; it never stores counts between accounts.
export const notificationCategories = [
  "friend_requests",
  "messages",
  "feed",
  "competitions",
  "announcements",
  "other",
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export type NotificationCounts = Record<NotificationCategory, number>;
export type NotificationState = {
  counts: NotificationCounts;
  preferences: Record<string, boolean>;
};
export const NOTIFICATIONS_CHANGED = "yaarzo:notifications-changed";

export function emptyCounts(): NotificationCounts {
  return { friend_requests: 0, messages: 0, feed: 0, competitions: 0, announcements: 0, other: 0 };
}

/** Stored notifications carry no category; the link each existing writer sets identifies it. */
export function categoryForLink(link: string | null): NotificationCategory {
  const path = (link ?? "").split("?")[0] ?? "";
  if (path === "/social/friend-requests") return "friend_requests";
  if (path === "/social/feed") return "feed";
  if (path === "/social/competitions") return "competitions";
  if (path === "/social/notifications") return "announcements";
  return "other";
}

/** Counts each notification once, however many times it was delivered. */
export function countByCategory(rows: { id: string; link: string | null }[]): NotificationCounts {
  const counts = emptyCounts();
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    counts[categoryForLink(row.link)] += 1;
  }
  return counts;
}

/** A switched-off category never counts; categories without a switch always do. */
export function qualifyingUnread(state: NotificationState | null | undefined): number {
  if (!state) return 0;
  return notificationCategories.reduce(
    (total, key) =>
      (state.preferences[key] ?? true) ? total + Math.max(0, state.counts[key] ?? 0) : total,
    0,
  );
}

/** Same lightness and transparency, red hue: the icon keeps its shape and only changes colour. */
export function alertPixel(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const light = (max + min) / 2;
  const spread = max - min;
  const saturation = spread === 0 ? 0 : spread / (1 - Math.abs(2 * light - 1));
  if (saturation < 0.15) return [r, g, b];
  const chroma = (1 - Math.abs(2 * light - 1)) * Math.max(saturation, 0.85);
  const base = light - chroma / 2;
  return [Math.round((base + chroma) * 255), Math.round(base * 255), Math.round(base * 255)];
}

/** The number drawn on the red icon: the real count, or 99+ above 99; nothing at zero. */
export function badgeLabel(count: number): string | null {
  const whole = Math.floor(count);
  if (!(whole > 0)) return null;
  return whole > 99 ? "99+" : String(whole);
}
