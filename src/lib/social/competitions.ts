import type { CompetitionProgress, SocialEntry, SocialProfile } from "./contracts";

/** Client-safe helpers for the Competitions hub. They only shape data the server already returned. */
export type CompetitionStatus = "live" | "upcoming" | "completed" | "draft";
export type CompetitionFilter = "all" | "live" | "upcoming" | "completed" | "mine";
export type CompetitionSort = "ending" | "newest" | "popular";

export function competitionStatus(e: SocialEntry, now: number): CompetitionStatus {
  if (e.status === "draft" || e.status === "pending") return "draft";
  if (e.status === "closed" || e.winnerId) return "completed";
  const start = e.startsAt ? Date.parse(e.startsAt) : NaN;
  const end = e.endsAt ? Date.parse(e.endsAt) : NaN;
  if (Number.isFinite(end) && now >= end) return "completed";
  if (Number.isFinite(start) && now < start) return "upcoming";
  return "live";
}

export function filterCompetitions(
  entries: SocialEntry[],
  filter: CompetitionFilter,
  search: string,
  now: number,
  participated: ReadonlySet<string> = new Set(),
) {
  const q = search.trim().toLowerCase();
  return entries.filter((e) => {
    if (e.kind !== "competition") return false;
    const s = competitionStatus(e, now);
    if (filter === "mine" ? !participated.has(e.id) : filter !== "all" && s !== filter)
      return false;
    if (filter === "all" && s === "draft") return false;
    return !q || `${e.title} ${e.body} ${e.category}`.toLowerCase().includes(q);
  });
}

export function sortCompetitions(entries: SocialEntry[], sort: CompetitionSort) {
  const end = (e: SocialEntry) => (e.endsAt ? Date.parse(e.endsAt) : Number.MAX_SAFE_INTEGER);
  return [...entries].sort((a, b) => {
    const d =
      sort === "ending"
        ? end(a) - end(b)
        : sort === "popular"
          ? b.likes + b.comments - (a.likes + a.comments)
          : Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return d || a.id.localeCompare(b.id);
  });
}

/** Featured: the live competition closing soonest, else the next upcoming one. */
export function featuredCompetition(
  entries: SocialEntry[],
  now: number,
  featuredIds: ReadonlySet<string> = new Set(),
) {
  const open = (e: SocialEntry) =>
    e.kind === "competition" && ["live", "upcoming"].includes(competitionStatus(e, now));
  const chosen = sortCompetitions(
    entries.filter((e) => featuredIds.has(e.id) && open(e)),
    "ending",
  )[0];
  if (chosen) return chosen;
  const live = sortCompetitions(
    entries.filter((e) => e.kind === "competition" && competitionStatus(e, now) === "live"),
    "ending",
  );
  if (live[0]) return live[0];
  return entries
    .filter((e) => e.kind === "competition" && competitionStatus(e, now) === "upcoming")
    .sort((a, b) => Date.parse(a.startsAt ?? "") - Date.parse(b.startsAt ?? ""))[0];
}

/** Level L starts at 250·L·(L−1) XP: 0, 500, 1500, 3000, 5000 … Derived only from ledger XP. */
export function levelStart(level: number) {
  return 250 * level * (level - 1);
}
export function levelFromXp(xp: number) {
  const safe = Number.isFinite(xp) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(xp))) : 0;
  // Invert the established quadratic threshold, then correct floating-point boundaries.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + safe / 62.5)) / 2));
  while (levelStart(level + 1) <= safe) level += 1;
  while (levelStart(level) > safe) level -= 1;
  const start = levelStart(level);
  const next = levelStart(level + 1);
  return { level, xp: safe, start, next, progress: (safe - start) / (next - start) };
}

/** Rank among the server-ordered leaderboard page; null when outside the loaded page. */
export function rankOf(profiles: SocialProfile[], userId: string) {
  const i = profiles.findIndex((p) => p.id === userId);
  return i < 0 ? null : i + 1;
}

export function timeLabel(e: SocialEntry, now: number) {
  const s = competitionStatus(e, now);
  const target = s === "upcoming" ? e.startsAt : e.endsAt;
  if (s === "completed") return "Completed";
  if (!target) return "No deadline";
  const ms = Date.parse(target) - now;
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor(ms / 3600000);
  const span =
    days >= 1 ? `${days} day${days === 1 ? "" : "s"}` : hours >= 1 ? `${hours} h` : "under an hour";
  return s === "upcoming" ? `Starts in ${span}` : `Ends in ${span}`;
}

export const badgeLabels: Record<CompetitionProgress["badges"][number]["badge"], string> = {
  "first-entry": "First Entry",
  "rising-creator": "Rising Creator",
  "poetry-master": "Poetry Master",
  "competition-champion": "Competition Champion",
  "three-time-winner": "Three-Time Winner",
  "seven-day-streak": "Seven-Day Streak",
  "community-favourite": "Community Favourite",
};

/** Mission rows from verified server progress; every row is pending while progress is unavailable. */
export function missionRows(progress: CompetitionProgress | null) {
  const m = progress?.missions;
  return [
    { label: "Submit a competition entry", reward: "Entry XP", done: !!m?.entry, detail: null },
    {
      label: "Enter three competitions",
      reward: "Rising Creator badge",
      done: (m?.threeEntries ?? 0) >= 3,
      detail: m ? `${m.threeEntries}/3` : null,
    },
    { label: "Get 10 likes on your entry", reward: "Bonus XP", done: !!m?.likes10, detail: null },
    {
      label: "Win your first competition",
      reward: "Champion badge",
      done: !!m?.firstWin,
      detail: null,
    },
  ];
}

/** Winner reward text: reviewed settings first, then the competition's own reward, never invented. */
export function rewardLabel(e: SocialEntry, progress: CompetitionProgress | null) {
  const s = progress?.settings.find((x) => x.competitionId === e.id);
  if (s) return `Up to ${s.firstXp.toLocaleString()} XP`;
  return e.reward && e.reward > 0 ? `${e.reward.toLocaleString()} XP` : "Reputation";
}

/**
 * Presentation tier derived from a real level: Guardians are the established
 * top of the room, VIPs are the next band, everyone else is Online. Tiers are
 * display groupings only — they change with XP, never stored.
 */
export function tierForLevel(level: number): "guardian" | "vip" | "online" {
  if (level >= 50) return "guardian";
  if (level >= 25) return "vip";
  return "online";
}
