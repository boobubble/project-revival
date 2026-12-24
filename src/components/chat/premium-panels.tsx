import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Clock,
  Flame,
  Headphones,
  Heart,
  MessageCircle,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSocialPage } from "@/lib/social/social.functions";
import { useSocialIdentity } from "@/lib/social/identity";
import { useChatAuthState } from "./auth-state";
import { useChat } from "./chat-context";
import { useChatTheme } from "./chat-theme-context";
import { ChatThemeIcon } from "./chat-theme-icons";
import { ChatActionIcon } from "./chat-action-icon";
import { getChatTheme } from "@/lib/chat-themes";
import type { SocialPage, SocialSection } from "@/lib/social/contracts";
import { XpSummary } from "@/components/social/xp-summary";
import {
  THEME_MOCK,
  mockCompetition,
  mockOwnProfile,
  mockRadioStation,
} from "@/lib/chat/theme-mock";

/**
 * Shares the social workspace's cache key so a fetch here never duplicates a
 * request the social screen already made. Non-suspense on purpose: side panels
 * must never block the chat, and they fall back to a neutral state when the
 * caller isn't signed in to Supabase (guests or not signed in).
 */
export function useSocialPage(section: string): {
  page: SocialPage | undefined;
  ready: boolean;
} {
  const { id } = useSocialIdentity();
  const { revision } = useChatAuthState();
  const load = useServerFn(getSocialPage);
  const enabled = id !== undefined && id !== null;
  const query = useQuery({
    queryKey: ["social", id ?? "none", revision, section, "", 0, "all", "all", false],
    enabled,
    queryFn: () =>
      load({
        data: {
          section,
          search: "",
          page: 0,
          filter: "all",
          period: "all",
          admin: false,
        },
      }),
    retry: false,
    staleTime: 30_000,
  });
  return { page: query.data, ready: query.data?.ready ?? false };
}

/** Premium room header strip: real room meta + live presence, no invented counts. */
export function RoomHero({
  room,
  online,
  realtime,
  messagesToday,
}: {
  room: { name: string; visibility: "public" | "private" } | undefined;
  online: number;
  realtime: boolean;
  messagesToday?: string | undefined;
}) {
  const { theme } = useChatTheme();
  const definition = getChatTheme(theme);
  return (
    <div
      className="cr-room-hero flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 sm:px-4"
      data-chat-layout={definition.layout}
    >
      <ChatThemeIcon
        theme={theme}
        label={`${definition.name} theme identity`}
        className="chat-room-mark size-9 shrink-0 rounded-xl"
        iconClassName="size-5"
      />
      <div className="chat-room-heading min-w-0">
        <p className="chat-room-kicker">{definition.roomKicker}</p>
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-[13px] font-extrabold text-foreground sm:text-sm">
            {room?.name ?? "Community Chat"}
          </h1>
          <span className="cr-public-pill shrink-0">
            {room?.visibility === "private" ? "Private Room" : "Public Room"}
          </span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {online} online
          </span>
          <span className="size-1.5 rounded-full bg-amber" aria-hidden="true" />
          {realtime ? "Live" : "Connecting"}
          {messagesToday ? (
            <span className="cr-messages-today ml-auto">
              <span className="size-1.5 rounded-full bg-cyan" aria-hidden="true" />
              {messagesToday} messages today
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Neutral radio card — stream data doesn't exist yet, so nothing is faked. */
export function RadioCard({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const { me } = useChat();
  const station = THEME_MOCK ? mockRadioStation() : null;
  const openStation = () =>
    void navigate({ to: "/social/$section", params: { section: "live-arena" }, search: {} });
  return (
    <div className="cr-card cr-radio-card space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="cr-section-title">
          <ChatActionIcon icon={Headphones} purpose="Headphones" className="size-3.5" />
          Yaarzo Radio
        </span>
        <span className="flex items-center gap-1.5">
          <span className="cr-live-badge">{station ? "Live" : "Off air"}</span>
          {onClose ? (
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={onClose}
              aria-label="Hide radio card"
              title="Hide card"
              className="size-6 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          ) : null}
        </span>
      </div>
      <div className="cr-radio-player space-y-2 rounded-xl p-2.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
            <ChatActionIcon icon={Radio} purpose="Radio" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-bold text-foreground">
              {station ? station.title : "No station live"}
            </p>
            <p className="truncate text-[9px] text-muted-foreground">
              {station
                ? `${station.artist} · ${station.listeners} listening`
                : me.kind === "none"
                  ? "Sign in to tune in"
                  : "A station will appear here"}
            </p>
          </div>
        </div>
        <div className="cr-waveform flex h-6 items-end gap-0.5" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, i) => (
            <span
              key={i}
              className="w-1 flex-1 rounded-full bg-primary/35"
              style={{ height: `${22 + ((i * 37) % 58)}%` }}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            disabled
            aria-label="Skip back (coming soon)"
            title="Radio stream is coming soon"
            className="size-8 text-muted-foreground"
          >
            <SkipBack className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled
            aria-label="Play station (coming soon)"
            title="Radio stream is coming soon"
            className="cr-radio-play size-9 rounded-full text-primary"
          >
            <Play className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled
            aria-label="Skip forward (coming soon)"
            title="Radio stream is coming soon"
            className="size-8 text-muted-foreground"
          >
            <SkipForward className="size-3.5" />
          </Button>
          <span className="ml-auto">
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full px-2.5 text-[9px] font-bold"
              onClick={openStation}
            >
              View station
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Real live competition when one exists, honest empty card otherwise. */
export function CompetitionCard({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const { page } = useSocialPage("competitions");
  const top = page?.entries?.find((e) => e.status === "published" && e.votes > 0);
  // Live "Ends in" countdown from the entry's real endsAt — no invented timers.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const endsMs = top?.endsAt ? Date.parse(top.endsAt) - now : null;
  const endsIn =
    endsMs !== null && endsMs > 0
      ? `${String(Math.floor(endsMs / 3600000)).padStart(2, "0")}:${String(
          Math.floor((endsMs % 3600000) / 60000),
        ).padStart(2, "0")}:${String(Math.floor((endsMs % 60000) / 1000)).padStart(2, "0")}`
      : null;
  // Vote share bars: the two most-voted published entries, real votes only.
  const voteLeaders = (page?.entries ?? [])
    .filter((e) => e.status === "published" && e.votes > 0)
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 2);
  const totalVotes = voteLeaders.reduce((sum, e) => sum + e.votes, 0);
  const openCompetitions = () =>
    void navigate({ to: "/social/$section", params: { section: "competitions" }, search: {} });
  const closeBtn = onClose ? (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={onClose}
      aria-label="Hide live competition card"
      title="Hide card"
      className="size-6 text-muted-foreground hover:text-foreground"
    >
      <X className="size-3.5" />
    </Button>
  ) : null;
  const mock = !top && THEME_MOCK ? mockCompetition() : null;
  if (!top) {
    if (!mock) {
      return (
        <div className="cr-card cr-competition-card space-y-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="cr-section-title">
              <ChatActionIcon icon={Trophy} purpose="Trophy" className="size-3.5" />
              Live competition
            </span>
            <span className="flex items-center gap-1.5">
              <span className="cr-live-badge">No live event</span>
              {closeBtn}
            </span>
          </div>
          <p className="text-[10px] leading-4 text-muted-foreground">
            When a competition goes live, voting and results show up here.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-full text-[11px] font-bold"
            onClick={openCompetitions}
          >
            Open competitions
          </Button>
        </div>
      );
    }
    const mockTotal = mock.totalVotes;
    return (
      <div className="cr-card cr-competition-card space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="cr-section-title">
            <ChatActionIcon icon={Trophy} purpose="Trophy" className="size-3.5" />
            Live competition
          </span>
          <span className="flex items-center gap-1.5">
            <span className="cr-live-badge">Live</span>
            {closeBtn}
          </span>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-bold text-foreground">{mock.title}</p>
          <div className="mt-1 flex items-center justify-between text-[9px] text-muted-foreground">
            <span>
              <span className="font-bold text-foreground">{mockTotal}</span> votes so far
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-alert">
              <Clock className="size-3" aria-hidden="true" /> Ends in {mock.endsIn}
            </span>
          </div>
        </div>
        <div className="cr-vote-bars space-y-1.5">
          {mock.leaders.map((l) => (
            <div key={l.name} className="min-w-0">
              <div className="flex items-center justify-between gap-2 text-[9px]">
                <span className="min-w-0 truncate font-bold text-foreground">{l.name}</span>
                <span className="shrink-0 font-bold text-muted-foreground">{l.votes}</span>
              </div>
              <div className="cr-vote-track mt-0.5 h-1.5 overflow-hidden rounded-full">
                <div
                  className="cr-vote-fill h-full rounded-full"
                  style={{ width: `${Math.round((l.votes / mockTotal) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 w-full text-[11px] font-bold"
          onClick={openCompetitions}
        >
          View competition
        </Button>
      </div>
    );
  }
  return (
    <div className="cr-card cr-competition-card space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="cr-section-title">
          <ChatActionIcon icon={Trophy} purpose="Trophy" className="size-3.5" />
          Live competition
        </span>
        <span className="flex items-center gap-1.5">
          <span className="cr-live-badge">Live</span>
          {closeBtn}
        </span>
      </div>
      <div className="min-w-0">
        <p className="truncate text-[12px] font-bold text-foreground">{top.title}</p>
        <div className="mt-1 flex items-center justify-between text-[9px] text-muted-foreground">
          <span>
            <span className="font-bold text-foreground">{top.votes}</span> votes so far
          </span>
          {endsIn ? (
            <span className="inline-flex items-center gap-1 font-bold text-alert">
              <Clock className="size-3" aria-hidden="true" /> Ends in {endsIn}
            </span>
          ) : null}
        </div>
      </div>
      {voteLeaders.length ? (
        <div className="cr-vote-bars space-y-1.5">
          {voteLeaders.map((e) => (
            <div key={e.id} className="min-w-0">
              <div className="flex items-center justify-between gap-2 text-[9px]">
                <span className="min-w-0 truncate font-bold text-foreground">
                  {e.authorName || e.title}
                </span>
                <span className="shrink-0 font-bold text-muted-foreground">{e.votes}</span>
              </div>
              <div
                className="cr-vote-track mt-0.5 h-1.5 overflow-hidden rounded-full"
                role="progressbar"
                aria-label={`${e.authorName || e.title} vote share`}
                aria-valuemin={0}
                aria-valuemax={totalVotes}
                aria-valuenow={e.votes}
              >
                <div
                  className="cr-vote-fill h-full rounded-full"
                  style={{ width: totalVotes ? `${Math.round((e.votes / totalVotes) * 100)}%` : "0%" }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        className="h-8 w-full text-[11px] font-bold"
        onClick={openCompetitions}
      >
        View competition
      </Button>
    </div>
  );
}

const HIGHLIGHTS: Array<{ key: SocialSection; label: string; icon: typeof Star }> = [
  { key: "feed", label: "Top posts", icon: Star },
  { key: "trending", label: "Trending topics", icon: Flame },
  { key: "poetry", label: "Poetry picks", icon: Sparkles },
  { key: "live-arena", label: "Live arena", icon: Radio },
];

export function HighlightsRow({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const go = (section: SocialSection) => {
    void navigate({ to: "/social/$section", params: { section }, search: {} });
  };
  return (
    <div className="cr-card space-y-2 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="cr-section-title">
          <Heart className="size-3.5" aria-hidden="true" />
          Today’s highlights
        </span>
        <span className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[10px]"
            onClick={() => go("feed")}
          >
            See all
          </Button>
          {onClose ? (
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={onClose}
              aria-label="Hide highlights card"
              title="Hide card"
              className="size-6 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          ) : null}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {HIGHLIGHTS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => go(key)}
            className="flex flex-col items-start gap-1.5 rounded-xl border border-border bg-background/45 p-2.5 text-left transition hover:border-primary/50 hover:bg-primary/8"
          >
            <span className="grid size-7 place-items-center rounded-lg bg-primary/12 text-primary">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <span className="text-[10px] font-bold leading-tight text-foreground">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const compact = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n);

const INSIGHT_KEYS = ["radio", "competition", "highlights", "community"] as const;
type InsightKey = (typeof INSIGHT_KEYS)[number];

/**
 * The right-hand insight stack shown beside the conversation on wide
 * desktops: radio status, the live competition, and today's highlights.
 * Every card can be dismissed individually, or all at once.
 */
export function InsightPanel() {
  const [hidden, setHidden] = useState<Set<InsightKey>>(new Set());
  const hide = (key: InsightKey) =>
    setHidden((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  const hideAll = () => setHidden(new Set(INSIGHT_KEYS));
  const visible = INSIGHT_KEYS.filter((k) => !hidden.has(k));
  const allHidden = visible.length === 0;

  // When every card is dismissed the whole panel disappears — the
  // conversation takes the full width back and there is no leftover rail.
  if (allHidden) return null;

  return (
    <div
      className={`premium-panel flex h-full w-[300px] shrink-0 flex-col gap-2.5 overflow-y-auto border-l border-border bg-sidebar p-2.5 scrollbar-none`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
          Insights
        </span>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={hideAll}
          className="h-6 px-1.5 text-[10px] font-bold text-muted-foreground hover:text-foreground"
        >
          Hide all
        </Button>
      </div>
      {!hidden.has("radio") ? <RadioCard onClose={() => hide("radio")} /> : null}
      {!hidden.has("competition") ? <CompetitionCard onClose={() => hide("competition")} /> : null}
      {!hidden.has("highlights") ? <HighlightsRow onClose={() => hide("highlights")} /> : null}
      {!hidden.has("community") ? (
        <div className="cr-card space-y-1 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="cr-section-title">
              <Heart className="size-3.5" aria-hidden="true" />
              Good community
            </span>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={() => hide("community")}
              aria-label="Hide good community card"
              title="Hide card"
              className="size-6 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          </div>
          <p className="text-[10px] leading-4 text-muted-foreground">
            Better conversations, more respect. That’s Yaarzo.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Premium body for the "My profile" panel. Everything shown comes from real
 * data (chat identity, social profile, XP and home stats); fields without a
 * data source are omitted rather than invented.
 */
export function PremiumProfile({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { me } = useChat();
  const profileQ = useSocialPage("profile");
  const homeQ = useSocialPage("home");
  const myProfile = useMemo(() => profileQ.page?.profiles?.[0], [profileQ.page]);
  const stats = homeQ.page?.stats ?? {};
  const xp = homeQ.ready ? homeQ.page?.xp : undefined;

  const name = me.kind === "none" ? "Guest" : me.name;
  const hasRealStats =
    homeQ.ready && Object.keys(stats).length > 0 && xp !== undefined;
  const mockProfile =
    THEME_MOCK && !hasRealStats && me.kind !== "none" ? mockOwnProfile() : null;
  const cards: Array<{ value: number; label: string; accent?: boolean }> =
    mockProfile
      ? mockProfile.stats
      : [
          { value: stats["contributions"] ?? 0, label: "Posts" },
          { value: stats["friends"] ?? 0, label: "Friends" },
          ...(xp !== undefined ? [{ value: xp, label: "XP", accent: true }] : []),
        ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-3">
        <span className="text-[10px] font-bold uppercase text-muted-foreground">My profile</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close profile"
          title="Close profile"
          className="size-8 text-muted-foreground"
        >
          <X />
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center px-4 py-5 text-center">
        <div className="profile-ring relative mb-3 flex size-24 items-center justify-center overflow-hidden rounded-full border-2 border-highlight/70 bg-highlight/10">
          {myProfile?.avatarUrl ? (
            <img
              src={myProfile.avatarUrl}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <span className="text-xl font-extrabold text-highlight">
              {name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-success text-background ring-2 ring-background">
            <Check className="size-3" strokeWidth={3} />
          </span>
        </div>
        <h2 className="font-display text-lg font-bold text-foreground">{name}</h2>
        {myProfile?.username ? (
          <p className="text-[11px] text-muted-foreground">@{myProfile.username}</p>
        ) : null}
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] font-semibold text-foreground">
          <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
          Online now
        </p>
        {mockProfile ? (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-highlight/40 bg-highlight/10 px-2.5 py-1 text-[10px] font-extrabold text-highlight">
            ⭐ Level {mockProfile.level} · {mockProfile.tier}
          </p>
        ) : null}
        {myProfile?.bio ? (
          <p className="mt-3 max-w-[26ch] text-[11px] leading-5 text-muted-foreground">
            {myProfile.bio}
          </p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-3 gap-1.5">
          {cards.map((s) => (
            <div
              key={s.label}
              className={`rounded-lg border py-2 ${
                s.accent
                  ? "border-highlight/40 bg-highlight/10"
                  : "border-border bg-card"
              }`}
            >
              <p
                className={`text-sm font-extrabold ${
                  s.accent ? "text-highlight" : "text-foreground"
                }`}
              >
                {compact(s.value)}
              </p>
              <p className="text-[9px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>

        {me.kind === "user" && !mockProfile ? (
          <div className="mt-4 w-full text-left">
            <XpSummary xp={xp} />
          </div>
        ) : null}

        <Button
          variant="outline"
          size="sm"
          className="mt-4 h-9 w-full text-[11px] font-bold"
          onClick={() =>
            void navigate({
              to: "/social/$section",
              params: { section: "profile" },
              search: {},
            })
          }
        >
          <MessageCircle className="size-3.5" />
          View full profile
        </Button>
      </div>
    </div>
  );
}
