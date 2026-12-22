import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronsLeft,
  MapPin,
  Music,
  Plane,
  Utensils,
  Clapperboard,
  Check,
  Clock,
  Crown,
  Flame,
  Headphones,
  Heart,
  MessageCircle,
  Play,
  Radio,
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

const TRENDING_TOPICS = [
  "Delhi",
  "Mumbai",
  "Cricket",
  "Bollywood",
  "Travel",
  "Food",
  "IPL",
  "Music",
];

/** Horizontal trending strip. Picking a chip opens in-room message search. */
export function TrendingRow({ onPick }: { onPick: (topic: string) => void }) {
  return (
    <div className="cr-trending-row mobile-hide-trending flex shrink-0 items-center overflow-x-auto scrollbar-none px-3 sm:px-4">
      <span className="cr-trending-label shrink-0">
        <ChatActionIcon icon={Flame} purpose="Trending" /> Trending
      </span>
      {TRENDING_TOPICS.map((topic) => (
        <button
          key={topic}
          type="button"
          className="cr-trending-chip shrink-0"
          onClick={() => onPick(topic)}
        >
          <ChatActionIcon
            icon={
              topic === "Music"
                ? Music
                : topic === "Travel"
                  ? Plane
                  : topic === "Food"
                    ? Utensils
                    : topic === "Bollywood"
                      ? Clapperboard
                      : topic === "Cricket" || topic === "IPL"
                        ? Trophy
                        : MapPin
            }
            purpose={topic}
          />
          {topic}
        </button>
      ))}
      <button
        type="button"
        className="cr-trending-chip shrink-0 border-dashed text-muted-foreground"
        onClick={() => onPick("")}
        aria-label="Clear topic filter"
      >
        All
      </button>
    </div>
  );
}

/** Premium room header strip: real room meta + live presence, no invented counts. */
export function RoomHero({
  room,
  online,
  realtime,
}: {
  room: { name: string; visibility: "public" | "private" } | undefined;
  online: number;
  realtime: boolean;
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
        </div>
      </div>
    </div>
  );
}

/** Honest placeholder for the tier system until rank data exists. */
export function MembersTierNote() {
  return (
    <div className="space-y-1 border-b border-border px-3.5 pb-2.5 pt-2">
      <div className="cr-section-title">
        <ChatActionIcon icon={Crown} purpose="Crown" className="size-3.5" />
        Guardians &amp; VIP
      </div>
      <p className="text-[9px] leading-4 text-muted-foreground">
        Rank tiers are coming soon. Everyone in this room is listed under “Online now.”
      </p>
    </div>
  );
}

/** Neutral radio card — stream data doesn't exist yet, so nothing is faked. */
export function RadioCard({ onClose }: { onClose?: () => void }) {
  const { me } = useChat();
  return (
    <div className="cr-card cr-radio-card space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="cr-section-title">
          <ChatActionIcon icon={Headphones} purpose="Headphones" className="size-3.5" />
          Yaarzo Radio
        </span>
        <span className="flex items-center gap-1.5">
          <span className="cr-live-badge">Off air</span>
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
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
          <ChatActionIcon icon={Radio} purpose="Radio" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-foreground">No station live</p>
          <p className="truncate text-[9px] text-muted-foreground">
            {me.kind === "none" ? "Sign in to tune in" : "A station will appear here"}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          disabled
          aria-label="Play station (coming soon)"
          title="Radio stream is coming soon"
          className="size-8 text-muted-foreground"
        >
          <Play className="size-4" />
        </Button>
      </div>
      <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
        <Clock className="size-3" aria-hidden="true" /> Radio stream is not enabled yet
      </div>
    </div>
  );
}

/** Real live competition when one exists, honest empty card otherwise. */
export function CompetitionCard({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const { page } = useSocialPage("competitions");
  const top = page?.entries?.find((e) => e.status === "published" && e.votes > 0);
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
  if (!top) {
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
        <p className="text-[9px] text-muted-foreground">{top.votes} votes so far</p>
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
  const restoreAll = () => setHidden(new Set());
  const visible = INSIGHT_KEYS.filter((k) => !hidden.has(k));
  const allHidden = visible.length === 0;

  return (
    <div
      className={`premium-panel flex h-full shrink-0 flex-col overflow-y-auto border-l border-border bg-sidebar p-2.5 scrollbar-none ${
        allHidden ? "w-12 items-center" : "w-[300px] gap-2.5"
      }`}
    >
      {allHidden ? (
        /* Collapsed rail: the 300px column shrinks to a 36px strip so the
           conversation gets the full width back; one click restores every card. */
        <button
          type="button"
          onClick={restoreAll}
          className="group flex w-full flex-col items-center gap-2 py-1"
          aria-label="Show all insights"
        >
          <span className="grid size-7 place-items-center rounded-lg border border-primary/40 bg-primary/10 text-primary transition group-hover:bg-primary/20">
            <ChevronsLeft className="size-4" />
          </span>
          <span className="text-[9px] font-bold tracking-wide text-primary [writing-mode:vertical-rl]">
            Show all insights
          </span>
        </button>
      ) : (
        <>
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
        </>
      )}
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
  const cards: Array<{ value: number; label: string }> = [
    { value: stats["contributions"] ?? 0, label: "Posts" },
    { value: stats["friends"] ?? 0, label: "Friends" },
  ];
  if (xp !== undefined) cards.push({ value: xp, label: "XP" });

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
        {myProfile?.bio ? (
          <p className="mt-3 max-w-[26ch] text-[11px] leading-5 text-muted-foreground">
            {myProfile.bio}
          </p>
        ) : null}

        <div className="mt-4 grid w-full grid-cols-3 gap-1.5">
          {cards.map((s) => (
            <div key={s.label} className="rounded-lg border border-border bg-card py-2">
              <p className="text-sm font-extrabold text-foreground">{compact(s.value)}</p>
              <p className="text-[9px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>

        {me.kind === "user" ? (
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
