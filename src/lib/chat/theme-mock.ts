import { levelStart } from "@/lib/social/competitions";

/**
 * Theme-mock switch. When true, purely-visual pieces that have no real data
 * source yet (tier levels, radio player, nav badges, "messages today") are
 * filled with deterministic mock values so the default theme matches the
 * design reference. Flip to false and everything falls back to the real
 * (empty) states — no fake numbers ever reach a real-data path.
 */
export const THEME_MOCK = false;

/**
 * Deterministic mock XP for a stable key (user id or name). Same key always
 * yields the same level, so tiers stay consistent across renders. Levels are
 * spread across the Guardian/VIP/Online bands so all three tier sections
 * show up populated.
 */
export function mockXpFor(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = h >>> 0;
  // Level 4..58: a few Guardians (lv>=45), several VIPs (lv 20..44), rest Online.
  const bucket = n % 23;
  const level =
    bucket < 3 ? 45 + (n % 14) : bucket < 8 ? 20 + ((n >>> 4) % 25) : 4 + ((n >>> 8) % 16);
  // Start of the level plus a deterministic fraction of the way to the next one.
  const start = levelStart(level);
  const span = levelStart(level + 1) - start;
  return start + Math.floor((span * (n % 7 + 1)) / 8);
}

/** Mock unread badges for the left-navigation rows (design reference counts). */
export const MOCK_NAV_BADGES: Record<string, string> = {
  Feed: "12",
  "Friend Requests": "3",
  Notifications: "8",
  "Direct Messages": "2",
};

/** Mock values for the sidebar radio card (no stream data exists yet). */
export const MOCK_SIDEBAR_RADIO = {
  station: "Yaarzo Radio",
  live: true,
  nowPlaying: "Midnight Vibes",
  artist: "Rū Ranjha",
  listeners: 64,
};

/** Mock "messages today" chip next to the online count in the room hero. */
export const MOCK_MESSAGES_TODAY = "2.4K";

/**
 * Real XP first, deterministic mock fallback only while THEME_MOCK is on.
 * Every call site already computes real XP; this just fills the gap.
 */
export function resolveXp(real: number | null | undefined, mockKey?: string): number | null | undefined {
  if (real != null && real >= 0) return real;
  if (THEME_MOCK && mockKey) return mockXpFor(mockKey);
  return real;
}

/** Mock stat values for a member profile card (deterministic per key). */
export function mockProfileStats(key: string) {
  const xp = mockXpFor(key);
  const h = (() => {
    let v = 5381;
    for (let i = 0; i < key.length; i++) v = (Math.imul(v, 33) ^ key.charCodeAt(i)) >>> 0;
    return v;
  })();
  const pick = (offset: number, max: number) => (h >>> offset) % max;
  return [
    { value: `${((pick(0, 90) + 20) / 10).toFixed(1)}K`, label: "Messages" },
    { value: String(pick(4, 240) + 20), label: "Explorations" },
    { value: `${((pick(8, 40) + 10) / 10).toFixed(1)}K`, label: "Reactions" },
    { value: String(pick(12, 200) + 8), label: "Friends" },
  ];
}

/** Deterministic quick-reaction count for a message — a few messages stay at zero. */
export function mockReactionCount(messageId: string, emoji: string): number {
  let h = 2166136261;
  const key = `${messageId}:${emoji}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = h >>> 0;
  if (n % 10 < 2) return 0;
  return 1 + (n % 14);
}

/** Static mock station for the radio player card. */
export function mockRadioStation() {
  return { title: "Midnight Vibes", artist: "DJ Ranjha", listeners: 34 };
}

/** Static mock live competition with a ~2h41m countdown and two vote leaders. */
export function mockCompetition() {
  return {
    title: "India Music Battle",
    totalVotes: 1284,
    endsIn: "02:41:18",
    leaders: [
      { name: "Sara", votes: 812 },
      { name: "Ranjha", votes: 472 },
    ],
  };
}

/** Mock level/tier + stat tiles for the "My profile" panel. */
export function mockOwnProfile() {
  return {
    level: 55,
    tier: "Elite",
    stats: [
      { value: 8432, label: "Messages" },
      { value: 126, label: "Reactions" },
      { value: 3240, label: "Friends" },
      { value: 124000, label: "XP", accent: true },
    ],
  };
}
