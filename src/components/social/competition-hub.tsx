import { Suspense, useMemo, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Award,
  BarChart3,
  Bookmark,
  CalendarDays,
  Camera,
  Check,
  Crown,
  Feather,
  Flame,
  Lock,
  Medal,
  Mic,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCompetitionProgress, getSocialPage } from "@/lib/social/social.functions";
import type {
  CompetitionProgress,
  SocialAction,
  SocialEntry,
  SocialPage,
} from "@/lib/social/contracts";
import {
  competitionStatus,
  featuredCompetition,
  filterCompetitions,
  badgeLabels,
  levelFromXp,
  missionRows,
  rewardLabel,
  rankOf,
  sortCompetitions,
  timeLabel,
  type CompetitionFilter,
  type CompetitionSort,
} from "@/lib/social/competitions";

type Run = (value: Omit<SocialAction, "requestId">) => Promise<boolean>;

const categoryIcon = (c: string) => {
  const v = c.toLowerCase();
  if (/photo/.test(v)) return Camera;
  if (/audio|mic|voice/.test(v)) return Mic;
  if (/art|draw|paint/.test(v)) return Palette;
  if (/poe|shay/.test(v)) return Feather;
  return Sparkles;
};

const statusLabel = { live: "Live", upcoming: "Upcoming", completed: "Completed", draft: "Draft" };

function useProgress(userId: string, revision: number) {
  const load = useServerFn(getCompetitionProgress);
  return useSuspenseQuery({
    queryKey: ["social", userId, revision, "competition-progress"],
    queryFn: () => load(),
    retry: false,
    staleTime: 15000,
  }).data;
}
const pending = "Starts once the competition rewards update is approved.";

export function CompetitionHub({
  data,
  userId,
  revision,
  canCreate,
  busy,
  run,
  onOpen,
  onCreate,
}: {
  data: SocialPage;
  userId: string;
  revision: number;
  canCreate: boolean;
  busy: boolean;
  run: Run;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [now] = useState(() => Date.now());
  const [filter, setFilter] = useState<CompetitionFilter>("all");
  const [sort, setSort] = useState<CompetitionSort>("ending");
  const [search, setSearch] = useState("");
  const progress = useProgress(userId, revision);
  const level = levelFromXp(data.xp);
  const joined = useMemo(() => new Set(progress?.participated ?? []), [progress]);
  const featured = featuredCompetition(
    data.entries,
    now,
    new Set(progress?.settings.filter((s) => s.featured).map((s) => s.competitionId)),
  );
  const participants = (id: string) =>
    progress?.settings.find((s) => s.competitionId === id)?.participants ?? null;
  const list = useMemo(
    () => sortCompetitions(filterCompetitions(data.entries, filter, search, now, joined), sort),
    [data.entries, filter, search, now, sort, joined],
  );
  const earned = new Set(progress?.badges.map((b) => b.badge) ?? []);
  const [allBadges, setAllBadges] = useState(false);
  const badgeList = (Object.keys(badgeLabels) as (keyof typeof badgeLabels)[]).slice(
    0,
    allBadges ? undefined : 4,
  );
  const chips: [CompetitionFilter, string][] = [
    ["all", "All Competitions"],
    ["live", "Live Now"],
    ["upcoming", "Upcoming"],
    ["completed", "Completed"],
  ];

  return (
    <div className="comp-hub grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-5">
        <header className="comp-hero grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl p-5">
          <div className="comp-trophy grid size-16 place-items-center rounded-2xl">
            <Trophy className="size-9 text-amber" />
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold sm:text-3xl">Competitions</h2>
            <p className="text-sm text-muted-foreground">
              Participate, compete and earn XP, badges and reputation on Yaarzo.
            </p>
          </div>
        </header>

        <Suspense
          fallback={
            <StatsRow xp={data.xp} level={level.level} rank={undefined} progress={progress} />
          }
        >
          <RankedStats
            userId={userId}
            revision={revision}
            xp={data.xp}
            level={level.level}
            progress={progress}
          />
        </Suspense>

        {featured ? (
          <section
            className="comp-featured rounded-2xl p-5 sm:p-7"
            aria-label="Featured competition"
          >
            <span className="comp-pill comp-pill-live">
              <Flame className="size-3.5" />
              {competitionStatus(featured, now) === "live" ? "Live Competition" : "Coming Soon"}
            </span>
            <h3 className="mt-3 break-words text-2xl font-extrabold sm:text-4xl">
              {featured.title}
            </h3>
            <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
              {featured.body}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <span className="flex items-center gap-1.5">
                <Trophy className="size-4 text-amber" />
                Winner: {rewardLabel(featured, progress)}
              </span>
              {participants(featured.id) !== null ? (
                <span className="flex items-center gap-1.5">
                  <Users className="size-4 text-primary" />
                  {participants(featured.id)} participants
                </span>
              ) : null}
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-4 text-highlight" />
                {timeLabel(featured, now)}
              </span>
            </div>
            <Button className="comp-cta mt-5 rounded-full" onClick={() => onOpen(featured.id)}>
              {competitionStatus(featured, now) === "live" ? "Participate Now" : "View details"}
            </Button>
          </section>
        ) : null}

        <div
          className="flex flex-wrap items-center gap-2"
          role="toolbar"
          aria-label="Competition filters"
        >
          {chips.map(([value, label]) => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? "default" : "outline"}
              aria-pressed={filter === value}
              className="rounded-full"
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={filter === "mine" ? "default" : "outline"}
            aria-pressed={filter === "mine"}
            className="rounded-full"
            disabled={!progress}
            title={progress ? undefined : pending}
            onClick={() => setFilter("mine")}
          >
            {progress ? null : <Lock />}
            My Participations
          </Button>
          {canCreate ? (
            <Button size="sm" className="comp-cta ml-auto rounded-full" onClick={onCreate}>
              <Plus />
              Create Competition
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search competitions"
              placeholder="Search competitions…"
              className="pl-9"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={sort} onValueChange={(v) => setSort(v as CompetitionSort)}>
            <SelectTrigger className="w-40" aria-label="Sort competitions">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ending">Ending soonest</SelectItem>
              <SelectItem value="newest">Newest</SelectItem>
              <SelectItem value="popular">Most entries</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-3">
          {list.map((e) => (
            <CompetitionCard
              key={e.id}
              entry={e}
              now={now}
              busy={busy || !data.ready}
              reward={rewardLabel(e, progress)}
              participants={participants(e.id)}
              entered={joined.has(e.id)}
              onOpen={() => onOpen(e.id)}
              onBookmark={() => void run({ action: "bookmark", id: e.id })}
            />
          ))}
          {!list.length ? (
            <p className="rounded-xl border border-border py-10 text-center text-sm text-muted-foreground">
              No competitions match this view yet.
            </p>
          ) : null}
        </div>
      </div>

      <aside className="flex min-w-0 flex-col gap-5">
        <section className="comp-panel rounded-2xl p-5">
          <h3 className="flex items-center gap-2 font-bold">
            <Crown className="size-5 text-amber" />
            Your Competition Profile
          </h3>
          <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <div className="comp-trophy grid size-16 place-items-center rounded-full">
              <Medal className="size-8 text-amber" />
            </div>
            <div className="min-w-0">
              <span className="comp-pill">Level {level.level} Competitor</span>
              <p className="mt-2 text-sm text-muted-foreground">
                {level.xp.toLocaleString()} / {level.next.toLocaleString()} XP
              </p>
              <div
                className="comp-bar mt-2"
                role="progressbar"
                aria-label="Progress to next level"
                aria-valuenow={Math.round(level.progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${Math.round(level.progress * 100)}%` }} />
              </div>
            </div>
          </div>
          {progress ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {progress.participations} participations · {progress.wins} wins · best streak{" "}
              {progress.bestStreak} days
            </p>
          ) : null}
        </section>
        <Suspense fallback={<div className="comp-panel h-60 animate-pulse rounded-2xl" />}>
          <Leaderboard userId={userId} revision={revision} />
        </Suspense>
        <section className="comp-panel rounded-2xl p-5">
          <h3 className="flex items-center gap-2 font-bold">
            <Target className="size-5 text-highlight" />
            Competition Missions
          </h3>
          <ul className="mt-3 flex flex-col gap-2">
            {missionRows(progress).map((m) => (
              <li
                key={m.label}
                className="comp-mission grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2.5"
              >
                {m.done ? (
                  <span className="grid size-5 place-items-center rounded-full bg-success text-background">
                    <Check className="size-3.5" />
                    <span className="sr-only">Completed</span>
                  </span>
                ) : (
                  <span
                    className="size-5 rounded-full border-2 border-muted-foreground/50"
                    aria-hidden
                  />
                )}
                <span className="min-w-0 text-sm">
                  {m.label}
                  {m.detail ? (
                    <span className="ml-2 text-xs text-muted-foreground">{m.detail}</span>
                  ) : null}
                </span>
                <span className="text-xs font-bold text-success">{m.reward}</span>
              </li>
            ))}
          </ul>
          {progress ? null : <p className="mt-3 text-xs text-muted-foreground">{pending}</p>}
        </section>
        <section className="comp-panel rounded-2xl p-5">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h3 className="flex items-center gap-2 font-bold">
              <Award className="size-5 text-amber" />
              Your Badges ({earned.size})
            </h3>
            <Button size="sm" variant="ghost" onClick={() => setAllBadges((v) => !v)}>
              {allBadges ? "Show less" : "View All"}
            </Button>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {badgeList.map((b) => (
              <li
                key={b}
                className={`comp-badge grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded-xl p-2.5 text-xs ${earned.has(b) ? "comp-badge-earned" : "text-muted-foreground"}`}
              >
                {earned.has(b) ? (
                  <Award className="size-4 text-amber" />
                ) : (
                  <Lock className="size-4" />
                )}
                <span className="min-w-0">
                  {badgeLabels[b]}
                  <span className="sr-only">{earned.has(b) ? ", earned" : ", locked"}</span>
                </span>
              </li>
            ))}
          </ul>
          {progress ? null : <p className="mt-3 text-xs text-muted-foreground">{pending}</p>}
        </section>
      </aside>
    </div>
  );
}

function CompetitionCard({
  entry,
  now,
  busy,
  reward,
  participants,
  entered,
  onOpen,
  onBookmark,
}: {
  entry: SocialEntry;
  now: number;
  busy: boolean;
  reward: string;
  participants: number | null;
  entered: boolean;
  onOpen: () => void;
  onBookmark: () => void;
}) {
  const status = competitionStatus(entry, now);
  const Icon = categoryIcon(entry.category);
  return (
    <article className="comp-card grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-2xl p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
      <div
        className={`comp-thumb comp-thumb-${status} grid size-20 place-items-center rounded-xl sm:size-24`}
      >
        <Icon className="size-9" />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 break-words text-lg font-bold">{entry.title}</h3>
          <span className={`comp-pill comp-pill-${status}`}>{statusLabel[status]}</span>
          {entered ? <span className="comp-pill">Entered</span> : null}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{entry.body}</p>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span className="capitalize">{entry.category}</span>
          {participants !== null ? (
            <span className="flex items-center gap-1">
              <Users className="size-3.5" />
              {participants} participants
            </span>
          ) : null}
          <span className="flex items-center gap-1">
            <CalendarDays className="size-3.5" />
            {timeLabel(entry, now)}
          </span>
          {entry.startsAt && entry.endsAt ? (
            <span>
              {new Date(entry.startsAt).toLocaleDateString()} –{" "}
              {new Date(entry.endsAt).toLocaleDateString()}
            </span>
          ) : null}
        </div>
      </div>
      <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:flex-col sm:items-end">
        <Button
          size="icon"
          variant="ghost"
          aria-label={entry.bookmarked ? "Remove bookmark" : "Save competition"}
          aria-pressed={entry.bookmarked}
          disabled={busy}
          onClick={onBookmark}
        >
          <Bookmark className={entry.bookmarked ? "fill-current text-primary" : ""} />
        </Button>
        <span className="comp-reward rounded-lg px-3 py-1.5 text-xs">
          Rewards <b className="block text-amber">{reward}</b>
        </span>
        <Button size="sm" className="comp-cta rounded-full" onClick={onOpen}>
          {status === "completed"
            ? "View Result"
            : status === "live" && !entered
              ? "Participate"
              : "View details"}
        </Button>
      </div>
    </article>
  );
}

function useLeaderboard(userId: string, revision: number, period: "all" | "month" | "week") {
  const load = useServerFn(getSocialPage);
  return useSuspenseQuery({
    queryKey: ["social", userId, revision, "leaderboard", "", 0, "all", period, false],
    queryFn: () =>
      load({
        data: { section: "leaderboard", search: "", page: 0, filter: "all", period, admin: false },
      }),
    staleTime: 30000,
  }).data;
}

function StatsRow({
  xp,
  level,
  rank,
  progress,
}: {
  xp: number;
  level: number;
  rank: number | null | undefined;
  progress: CompetitionProgress | null;
}) {
  const items = [
    [Star, "Your XP", xp.toLocaleString()],
    [BarChart3, "Level", String(level)],
    [Flame, "Streak", progress ? `${progress.streak} days` : "—"],
    [Award, "Badges", progress ? String(progress.badges.length) : "—"],
    [Crown, "Rank (Overall)", rank === undefined ? "…" : rank === null ? "30+" : `#${rank}`],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map(([Icon, label, value]) => (
        <div
          key={label}
          className="comp-stat grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl p-3"
        >
          <Icon className="size-7 text-amber" />
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">{label}</p>
            <p className="truncate text-lg font-extrabold">{value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function RankedStats({
  userId,
  revision,
  xp,
  level,
  progress,
}: {
  userId: string;
  revision: number;
  xp: number;
  level: number;
  progress: CompetitionProgress | null;
}) {
  const board = useLeaderboard(userId, revision, "all");
  return (
    <StatsRow xp={xp} level={level} rank={rankOf(board.profiles, userId)} progress={progress} />
  );
}

function Leaderboard({ userId, revision }: { userId: string; revision: number }) {
  const [period, setPeriod] = useState<"all" | "month" | "week">("month");
  const board = useLeaderboard(userId, revision, period);
  const mine = rankOf(board.profiles, userId);
  return (
    <section className="comp-panel rounded-2xl p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h3 className="truncate font-bold">Competition Leaderboard</h3>
        <Select value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <SelectTrigger className="h-8 w-32" aria-label="Leaderboard period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="week">Weekly</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
            <SelectItem value="all">All Time</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <ol className="mt-3 flex flex-col gap-2">
        {board.profiles.slice(0, 5).map((p, i) => (
          <li
            key={p.id}
            className={`grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 ${p.id === userId ? "comp-mission" : ""}`}
          >
            <span
              className={`comp-rank comp-rank-${i + 1} grid size-7 place-items-center rounded-full text-xs font-bold`}
            >
              {i + 1}
            </span>
            {p.avatarUrl ? (
              <img src={p.avatarUrl} alt="" className="size-8 rounded-full object-cover" />
            ) : (
              <span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-bold">
                {p.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 truncate text-sm font-semibold">
              {p.name}
              <span className="block text-xs font-normal text-muted-foreground">
                {p.totalXp === null ? "Level unavailable" : `Level ${levelFromXp(p.totalXp ?? p.xp).level}`}
              </span>
            </span>
            <span className="text-sm font-semibold">{p.xp.toLocaleString()} {period === "all" ? "XP" : period === "week" ? "7-day XP" : "30-day XP"}</span>
          </li>
        ))}
        {!board.profiles.length ? (
          <li className="py-4 text-center text-sm text-muted-foreground">
            No XP earned in this period yet.
          </li>
        ) : null}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">
        Your rank: {mine === null ? "outside the top 30" : `#${mine}`}
      </p>
    </section>
  );
}
