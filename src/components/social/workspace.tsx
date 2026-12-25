import { RadioWorkspace } from "./radio-workspace";
import { checkOwnUsername } from "@/lib/auth/identity.functions";
import { NotificationSettings } from "@/components/notifications/notification-settings";
import { usernameSchema } from "@/lib/auth/identity";
import {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useSuspenseQuery, useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Flag,
  Heart,
  ImagePlus,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { getSocialPage, changeSocial } from "@/lib/social/social.functions";
import { useSocialIdentity } from "@/lib/social/identity";
import { useOptionalChat } from "@/components/chat/chat-context";
import { GUEST_RESTRICTED } from "@/lib/chat/chat-errors";
import {
  findPoetryBackground,
  resolvePoetryBackground,
  overlayOpacity,
} from "@/lib/social/poetry-backgrounds";
import { PoetryBackgroundGallery } from "./poetry-background-gallery";
import { PoetryPreview } from "./poetry-preview";
import {
  actionSchema,
  canVote,
  safeInternalLink,
  sectionLabels,
  type SocialAction,
  type SocialEntry,
  type SocialPage,
  type SocialProfile,
  sections,
  type SocialSection,
  type EntryKind,
} from "@/lib/social/contracts";
import { CommunityDetail } from "./community-detail";
import { FeatureSettings } from "./feature-settings";
import { saveChatProfile } from "@/lib/chat/chat.functions";
import {
  uploadProfileImage,
  clearProfileImage,
  getMyProfileImages,
} from "@/lib/chat/profile-image.functions";
import { profileImageUrl } from "@/lib/chat/profile-assets";
import { ConfirmAction } from "./confirm-action";
import { ProfilePicker } from "./profile-picker";
import { SectionHeading } from "./section-heading";
import { XpSummary } from "./xp-summary";
import { ProfileHub } from "./profile-hub";
import { FeedComposer } from "./feed-composer";
import { CompetitionHub } from "./competition-hub";
import { CompetitionRewardsAdmin } from "./competition-rewards-admin";
import { FeedAccountPrompt, type ComposeMode, FeedDashboard, FeedFilters } from "./feed-dashboard";
import {
  isoDateTime,
  localDateTime,
  shareEntry,
  sortEntries,
  type EntrySort,
} from "@/lib/social/workflows";

const kinds: Record<string, EntryKind> = {
  feed: "post",
  poetry: "poem",
  confessions: "confession",
  competitions: "competition",
  communities: "community",
  "live-arena": "live",
  radio: "live",
  notifications: "announcement",
  blog: "post",
  "landing-pages": "post",
};
const friendly = (error: unknown) =>
  error instanceof Error && /Administrator/.test(error.message)
    ? "Sign in with an authorized account to continue."
    : error instanceof Error && /Unauthorized/.test(error.message)
      ? GUEST_RESTRICTED
      : "This section could not be loaded. Please retry.";
class WorkspaceBoundary extends Component<
  { children: ReactNode; retry: () => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    console.error("[Social] workspace boundary caught an error:", {
      errorName: error.name,
    });
  }
  override render() {
    return this.state.failed ? (
      <div role="alert" className="mx-auto max-w-xl py-12 text-center">
        <Shield className="mx-auto mb-4 size-8 text-primary" />
        <h2 className="font-bold">Unable to load this section</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account may not have access, or the service is temporarily unavailable.
        </p>
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => {
            this.props.retry();
            this.setState({ failed: false });
          }}
        >
          <RefreshCw />
          Retry
        </Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function CommunityWorkspace({
  section,
  admin = false,
  entryId,
  composeRequest = 0,
}: {
  section: string;
  composeRequest?: number;
  admin?: boolean;
  entryId?: string | undefined;
}) {
  const { id, revision } = useSocialIdentity();
  const client = useQueryClient();
  const title =
    sectionLabels[section as SocialSection] ??
    section
      .split("-")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(" ");
  const content = (
    <div
      data-section={section}
      className={
        section === "feed"
          ? "social-workspace feed-workspace flex min-w-0 flex-col gap-4"
          : `social-workspace mx-auto flex w-full ${section === "competitions" && !admin ? "max-w-7xl" : "max-w-5xl"} flex-col gap-6 px-4 pb-8 sm:px-7`
      }
    >
      {section !== "feed" && !(section === "competitions" && !admin && id) ? (
        <SectionHeading
          section={section}
          title={section === "home" ? "Welcome to Yaarzo" : title}
          admin={admin}
        />
      ) : null}
      {id === undefined ? (
        <LoadingWorkspace />
      ) : id === null && section === "feed" ? (
        <FeedAccountPrompt composeRequest={composeRequest} />
      ) : id === null ? (
        <div className="social-empty border-y border-border py-10 text-center">
          <h2 className="font-semibold">
            {admin ? "Sign in to continue" : "Members only for now"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {admin ? "An administrator account is required." : GUEST_RESTRICTED}
          </p>
          {admin ? (
            <Button className="mt-5" asChild>
              <Link to="/chatroom" search={{ account: "signin" }}>
                Open my account
              </Link>
            </Button>
          ) : (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link to="/account" search={{ mode: "signup" }}>
                  Join Yaarzo
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/account" search={{ mode: "signin" }}>
                  Login
                </Link>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <WorkspaceBoundary
          key={`${id}:${revision}:${section}`}
          retry={() => client.removeQueries({ queryKey: ["social", id, revision, section] })}
        >
          <Suspense fallback={<LoadingWorkspace />}>
            <WorkspaceData
              key={`${id}:${revision}:${section}`}
              section={section}
              admin={admin}
              userId={id}
              revision={revision}
              entryId={entryId}
              composeRequest={composeRequest}
            />
          </Suspense>
        </WorkspaceBoundary>
      )}
    </div>
  );
  return section === "feed" && !admin ? <FeedDashboard>{content}</FeedDashboard> : content;
}
function LoadingWorkspace() {
  return (
    <div role="status" aria-label="Loading community" className="space-y-4 py-6">
      {[0, 1, 2].map((n) => (
        <div
          key={n}
          className="h-24 animate-pulse rounded-md bg-secondary motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}
function WorkspaceData({
  section,
  admin,
  userId,
  revision,
  entryId,
  composeRequest,
}: {
  composeRequest: number;
  section: string;
  admin: boolean;
  userId: string;
  revision: number;
  entryId?: string | undefined;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<EntrySort>("newest");
  const [notificationFilter, setNotificationFilter] = useState("all");
  const [period, setPeriod] = useState<"all" | "week" | "month">("all");
  const [editing, setEditing] = useState<SocialEntry | null>(null);
  const [compose, setCompose] = useState(false);
  const [composeMode, setComposeMode] = useState<ComposeMode>("post");
  useEffect(() => {
    if (composeRequest > 0) {
      setComposeMode("post");
      setCompose(true);
    }
  }, [composeRequest]);
  const [detail, setDetail] = useState<string | null>(entryId ?? null);
  useEffect(() => {
    setDetail(entryId ?? null);
  }, [entryId]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const load = useServerFn(getSocialPage);
  const loadMyImages = useServerFn(getMyProfileImages);
  const change = useServerFn(changeSocial);
  const client = useQueryClient();
  const navigate = useNavigate();
  const identity = useSocialIdentity();
  const alive = useRef({ userId, revision });
  alive.current = { userId: identity.id ?? "", revision: identity.revision };
  const { data, refetch } = useSuspenseQuery({
    queryKey: ["social", userId, revision, section, query, page, filter, period, admin],
    queryFn: () => load({ data: { section, search: query, page, filter, period, admin } }),
    retry: false,
    staleTime: 15000,
  });
  // Cover images live in profiles.cover_url, which the social_page RPC has not
  // returned yet; fetch them directly so the profile hero can render the banner.
  const myImagesQuery = useQuery({
    queryKey: ["profile-images", userId, revision],
    queryFn: async () => {
      const r = await loadMyImages();
      if (!r.ok) return null;
      return { avatar: r.data.avatar, cover: r.data.cover };
    },
    retry: false,
    enabled: section === "profile",
  });
  const myCoverUrl = myImagesQuery.data?.cover ?? null;
  const ownProfile = data.profiles.find((p) => p.id === userId);
  const myProfile = ownProfile ? { ...ownProfile, coverUrl: myCoverUrl } : undefined;
  const mutation = useMutation({
    mutationFn: (value: SocialAction) => change({ data: actionSchema.parse(value) }),
    onSuccess: (r, value) => {
      if (alive.current.userId !== userId || alive.current.revision !== revision) return;
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setNotice(
        r.backgroundSaved === false
          ? "Saved. The poem was published without its background, because background saving isn't switched on yet."
          : "Saved.",
      );
      setError(null);
      if (["create", "edit", "announce"].includes(value.action)) {
        setCompose(false);
        setEditing(null);
      }
      void client.invalidateQueries({ queryKey: ["social", userId, revision] });
    },
    onError: (e) => {
      if (alive.current.userId === userId && alive.current.revision === revision)
        setError(friendly(e));
    },
  });
  const retryKeys = useRef(new Map<string, string>());
  const run = async (value: Omit<SocialAction, "requestId">): Promise<boolean> => {
    if (mutation.isPending) return false;
    if (!data.ready) {
      setError(data.message ?? "Saving is currently unavailable.");
      return false;
    }
    const checked = actionSchema.safeParse({ ...value, requestId: crypto.randomUUID() });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check your entry.");
      return false;
    }
    setError(null);
    setNotice(null);
    const signature = JSON.stringify(value);
    const requestId = retryKeys.current.get(signature) ?? crypto.randomUUID();
    retryKeys.current.set(signature, requestId);
    try {
      const result = await mutation.mutateAsync({ ...value, requestId });
      if (alive.current.userId !== userId || alive.current.revision !== revision) return false;
      if (result.ok) retryKeys.current.delete(signature);
      return result.ok;
    } catch {
      return false;
    }
  };
  const kind = kinds[section];
  const canCreate = !!kind && (!["competition", "announcement", "live"].includes(kind) || admin);
  function openDetail(id: string) {
    setDetail(id);
    if (!admin)
      void navigate({
        to: "/social/$section",
        params: { section },
        search: { entry: id },
        replace: true,
      });
  }
  const hub = section === "competitions" && !admin;
  return (
    <>
      {hub ? (
        <Suspense fallback={<LoadingWorkspace />}>
          <CompetitionHub
            data={data}
            userId={userId}
            revision={revision}
            canCreate={canCreate}
            busy={mutation.isPending}
            run={run}
            onOpen={openDetail}
            onCreate={() => {
              setEditing(null);
              setCompose(true);
            }}
          />
        </Suspense>
      ) : null}
      {section === "feed" ? (
        <div className="feed-composer rounded-lg border border-border bg-card p-3">
          <Button
            variant="outline"
            className="h-11 w-full justify-start gap-3 rounded-full whitespace-normal text-left text-muted-foreground"
            onClick={() => {
              setEditing(null);
              setComposeMode("post");
              setCompose(true);
            }}
          >
            <Plus className="text-highlight" />
            What's on your mind?
          </Button>
        </div>
      ) : null}
      {section === "feed" ? <FeedFilters /> : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search);
          setPage(0);
        }}
        className={
          hub
            ? "hidden"
            : section === "feed"
              ? "feed-search grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2"
              : "flex flex-wrap items-center gap-2"
        }
      >
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search this section"
            placeholder="Search…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            maxLength={100}
          />
        </div>
        <Button type="submit" variant="outline" size="icon" aria-label="Search" title="Search">
          <Search />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          title="Refresh"
          aria-label="Refresh"
          onClick={() => void refetch().catch((e) => setError(friendly(e)))}
        >
          <RefreshCw />
        </Button>
        {canCreate && section !== "feed" ? (
          <Button
            type="button"
            onClick={() => {
              setEditing(null);
              setCompose(true);
            }}
          >
            <Plus />
            {kind === "confession"
              ? "Submit anonymously"
              : kind === "competition"
                ? "Create competition"
                : kind === "community"
                  ? "Create community"
                  : "Create"}
          </Button>
        ) : null}
      </form>
      <div className={hub ? "hidden" : "flex flex-wrap items-center gap-3"}>
        {[
          "feed",
          "poetry",
          "confessions",
          "competitions",
          "communities",
          "friend-requests",
        ].includes(section) ? (
          <Select
            value={filter}
            onValueChange={(v) => {
              setFilter(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Content filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[
                "all",
                "mine",
                ...(admin ? ["pending", "published", "closed"] : []),
                ...(section === "friend-requests" ? ["incoming", "outgoing", "friends"] : []),
              ].map((v) => (
                <SelectItem value={v} key={v}>
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {section === "trending" ? (
          <Select
            value={filter}
            onValueChange={(value) => {
              setFilter(value);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Trending category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Posts</SelectItem>
              <SelectItem value="users">People</SelectItem>
              <SelectItem value="topics">Topics</SelectItem>
            </SelectContent>
          </Select>
        ) : null}
        {["trending", "leaderboard"].includes(section) ? (
          <Select
            value={period}
            onValueChange={(v) => {
              setPeriod(v as typeof period);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-40" aria-label="Ranking period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="week">This week</SelectItem>
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {data.entries.length > 1 && section !== "trending" && !hub ? (
        <Select
          value={sort}
          onValueChange={(value) => {
            if (value === "newest" || value === "oldest" || value === "activity") setSort(value);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Sort this page">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest on this page</SelectItem>
            <SelectItem value="oldest">Oldest on this page</SelectItem>
            <SelectItem value="activity">Most active on this page</SelectItem>
          </SelectContent>
        </Select>
      ) : null}
      {data.message ? (
        <div
          role="status"
          className="flex items-start gap-3 border-y border-border py-4 text-sm text-muted-foreground"
        >
          <Shield className="mt-0.5 size-4 shrink-0 text-amber" />
          {data.message}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      ) : null}
      {section === "home" ? <HomeOverview data={data} /> : null}
      {admin && ["features", "settings"].includes(section) ? (
        <FeatureSettings data={data} run={run} busy={mutation.isPending} />
      ) : null}
      {admin && section === "competitions" ? (
        <CompetitionRewardsAdmin entries={data.entries} userId={userId} revision={revision} />
      ) : null}
      {section === "profile" ? (
        <ProfileHub
          key={`${userId}:${revision}`}
          profile={myProfile}
          stats={data.stats}
        >
          <ProfileEditor
            profile={myProfile}
            onSaved={() => {
              void refetch();
              client.invalidateQueries({ queryKey: ["profile-images", userId, revision] });
            }}
            revision={revision}
          />
        </ProfileHub>
      ) : null}
      {["find-friends", "friend-requests", "leaderboard", "users", "profiles"].includes(section) ||
      (section === "trending" && filter === "users") ? (
        <div className="social-items social-profiles">
          {data.profiles.map((p, index) => (
            <ProfileRow
              key={p.id}
              profile={p}
              returnSection={sections.find(item => item === section) ?? "find-friends"}
              rank={
                section === "leaderboard" || section === "trending" ? page * 30 + index + 1 : null
              }
              current={p.id === userId}
              rankMetric={section === "trending" ? "activity" : "xp"}
              period={period}
              available={data.ready}
              busy={mutation.isPending}
              run={run}
            />
          ))}
        </div>
      ) : null}
      {section === "trending" && filter === "topics" ? (
        <div className="social-items">
          {data.topics.map((topic) => (
            <article key={topic.name} className="flex items-center justify-between gap-3 py-4">
              <h2 className="min-w-0 break-words font-bold text-primary">#{topic.name}</h2>
              <span className="shrink-0 text-xs text-muted-foreground">
                {topic.posts} posts · {Math.round(topic.score)} activity
              </span>
            </article>
          ))}
        </div>
      ) : null}
      {section === "wallet" || section === "rewards" || section === "levels" ? (
        <XpView data={data} admin={admin} run={run} busy={mutation.isPending} />
      ) : null}
      {section === "notifications" ? (
        <div className="social-items">
          <Select value={notificationFilter} onValueChange={setNotificationFilter}>
            <SelectTrigger className="w-40" aria-label="Notification filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All on this page</SelectItem>
              <SelectItem value="unread">Unread</SelectItem>
              <SelectItem value="read">Read</SelectItem>
            </SelectContent>
          </Select>
          {data.ready &&
          !data.notifications.some(
            (n) =>
              notificationFilter === "all" ||
              (notificationFilter === "read" ? !!n.readAt : !n.readAt),
          ) ? (
            <p className="py-4 text-sm text-muted-foreground">
              No matching notifications on this page.
            </p>
          ) : null}
          {data.notifications
            .filter(
              (n) =>
                notificationFilter === "all" ||
                (notificationFilter === "read" ? !!n.readAt : !n.readAt),
            )
            .map((n) => (
              <article key={n.id} className="flex items-start gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{n.title}</h2>
                  <p className="mt-1 break-words text-sm text-muted-foreground">{n.body}</p>
                  <time className="text-xs text-muted-foreground">
                    {new Date(n.createdAt).toLocaleString()}
                  </time>
                  {safeInternalLink(n.link) ? (
                    <Button variant="link" asChild>
                      <a href={safeInternalLink(n.link) ?? "/"}>Open</a>
                    </Button>
                  ) : null}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Mark read"
                  aria-label="Mark read"
                  disabled={!data.ready || !!n.readAt || mutation.isPending}
                  onClick={() => run({ action: "mark-read", id: n.id })}
                >
                  <Check />
                </Button>
              </article>
            ))}
          <NotificationPreferences data={data} run={run} busy={mutation.isPending} />
        </div>
      ) : null}
      {section === "radio" ? <RadioWorkspace admin={admin} /> : null}
      {section === "live-arena" ? (
        <p className="text-sm text-muted-foreground">
          Live audio and video are unavailable until an authorized media provider is connected.
        </p>
      ) : null}
      <div className="social-items">
        {(hub ? [] : section === "trending" ? data.entries : sortEntries(data.entries, sort)).map(
          (entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              userId={userId}
              admin={admin}
              available={data.ready}
              busy={mutation.isPending}
              run={run}
              detail={() => openDetail(entry.id)}
              edit={() => {
                setEditing(entry);
                setCompose(true);
              }}
            />
          ),
        )}
      </div>
      {!data.entries.length &&
      !data.profiles.length &&
      !data.notifications.length &&
      !data.transactions.length &&
      data.ready &&
      !hub ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No results yet.</p>
      ) : null}
      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          variant="outline"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <ArrowLeft />
          Previous
        </Button>
        <span className="text-xs text-muted-foreground">Page {page + 1}</span>
        <Button variant="outline" disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)}>
          Next
          <ArrowRight />
        </Button>
      </div>
      <ContentComposer
        open={compose}
        onOpenChange={setCompose}
        entry={editing}
        mode={section === "feed" && !editing ? composeMode : "post"}
        unified={section === "feed" && !editing}
        kind={
          editing?.kind ??
          (section === "feed" && composeMode === "poem" ? "poem" : (kind ?? "post"))
        }
        available={data.ready}
        busy={mutation.isPending}
        error={error}
        run={run}
      />
      <Dialog
        open={detail !== null}
        onOpenChange={(v) => {
          if (!v) {
            setDetail(null);
            if (!admin)
              void navigate({
                to: "/social/$section",
                params: { section },
                search: {},
                replace: true,
              });
          }
        }}
      >
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{hub ? "Competition" : "Conversation"}</DialogTitle>
            <DialogDescription>
              {hub ? "Details, entries, voting and results" : "Comments and replies"}
            </DialogDescription>
          </DialogHeader>
          {detail ? (
            <Suspense fallback={<LoadingWorkspace />}>
              <EntryConversation
                key={detail}
                id={detail}
                section={section}
                userId={userId}
                revision={revision}
                admin={admin}
                busy={mutation.isPending}
                error={error}
                run={run}
              />
            </Suspense>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
function HomeOverview({ data }: { data: SocialPage }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Object.entries(data.stats).map(([key, value]) => (
          <div key={key} className="border-l-2 border-primary pl-4">
            <p className="text-2xl font-extrabold">{value.toLocaleString()}</p>
            <p className="text-xs capitalize text-muted-foreground">{key.replaceAll("_", " ")}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {["feed", "find-friends", "friend-requests", "notifications", "wallet", "communities"].map(
          (section) => (
            <Button variant="outline" asChild key={section}>
              <Link to="/social/$section" params={{ section }} search={{}}>
                {sectionLabels[section as SocialSection]}
              </Link>
            </Button>
          ),
        )}
      </div>
    </div>
  );
}
function ProfileRow({
  returnSection,
  profile: p,
  rank,
  current,
  available,
  busy,
  run,
  rankMetric = "xp",
  period = "all",
}: {
  returnSection: SocialSection;
  profile: SocialProfile;
  rank: number | null;
  current: boolean;
  available: boolean;
  busy: boolean;
  run: (d: Omit<SocialAction, "requestId">) => Promise<boolean>;
  rankMetric?: "activity" | "xp";
  period?: "all" | "week" | "month";
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <article className="flex flex-wrap items-center gap-3 py-4">
      {rank ? <span className="w-7 text-center font-extrabold text-primary">{rank}</span> : null}
      <div className="flex size-10 items-center justify-center rounded-full border border-primary/40 bg-primary/10 font-bold text-primary">
        {p.avatarUrl ? (
          <img src={p.avatarUrl} alt={p.name} className="size-full rounded-full object-cover" />
        ) : (
          p.name.slice(0, 2).toUpperCase()
        )}
      </div>
      <div className="min-w-0 flex-1 basis-32">
        <Button
          variant="link"
          className="h-auto max-w-full justify-start p-0 text-left whitespace-normal break-words"
          onClick={() => setProfileOpen(true)}
        >
          {p.name}
        </Button>
        <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{p.name}</DialogTitle>
              <DialogDescription>
                {p.username ? `@${p.username}` : "Yaarzo member"}
              </DialogDescription>
            </DialogHeader>
            <p className="whitespace-pre-wrap break-words text-sm">{p.bio || "No bio yet."}</p>
            <XpSummary xp={p.totalXp === undefined ? p.xp : p.totalXp} />
            <p className="text-xs capitalize text-muted-foreground">
              {current ? "Your profile" : p.friendship === "none" ? "Not connected" : p.friendship}
            </p>
          </DialogContent>
        </Dialog>
        <p className="break-words text-xs text-muted-foreground">
          {p.username ? `@${p.username}` : p.bio}
        </p>
        <XpSummary xp={p.totalXp === undefined ? p.xp : p.totalXp} compact />
        {rank ? (
          <p className="text-sm text-amber">
            {rankMetric === "activity"
              ? `${p.trendingScore.toLocaleString()} activity`
              : period !== "all" ? `${p.xp.toLocaleString()} ${period === "week" ? "7-day" : "30-day"} XP` : null}
          </p>
        ) : null}
      </div>
      {!current && !rank ? (
        <div className="flex flex-wrap gap-1">
          {available ? <Button asChild variant="outline"><Link to="/chatroom" search={{ view: "messages", recipient: p.id, returnSection }}><MessageCircle /> Message</Link></Button> : null}
          {p.friendship === "incoming" ? (
            <>
              <Button
                disabled={!available || busy}
                onClick={() => run({ action: "friend-accept", id: p.id })}
              >
                <Check />
                Accept
              </Button>
              <Button
                variant="outline"
                disabled={!available || busy}
                onClick={() => run({ action: "friend-reject", id: p.id })}
              >
                Decline
              </Button>
            </>
          ) : p.friendship === "friends" ? (
            <ConfirmAction
              title="Remove friend?"
              description={`Remove your connection with ${p.name}.`}
              disabled={!available || busy}
              onConfirm={() => run({ action: "friend-remove", id: p.id })}
            >
              Remove friend
            </ConfirmAction>
          ) : p.friendship === "outgoing" ? (
            <Button
              variant="outline"
              disabled={!available || busy}
              onClick={() => run({ action: "friend-cancel", id: p.id })}
            >
              Cancel request
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={!available || busy}
              onClick={() => run({ action: "friend-request", targetUserId: p.id })}
            >
              <UserPlus />
              Add friend
            </Button>
          )}
        </div>
      ) : null}
    </article>
  );
}
function EntryRow({
  entry: e,
  userId,
  admin,
  available,
  busy,
  run,
  detail,
  edit,
}: {
  entry: SocialEntry;
  userId: string;
  admin: boolean;
  available: boolean;
  busy: boolean;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
  detail: () => void;
  edit: () => void;
}) {
  const [report, setReport] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [shareResult, setShareResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [shareUrl, setShareUrl] = useState("");
  const [reason, setReason] = useState("");
  const [reportError, setReportError] = useState(false);
  const owned = e.owned || e.authorId === userId;
  const safe = available && !busy;
  return (
    <article className="min-w-0 py-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-sm font-bold text-primary">
          {e.authorName.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="break-words text-sm font-bold">{e.authorName}</h3>
          <p className="text-[11px] capitalize text-muted-foreground">
            {e.kind === "poem" ? "Poetry" : e.kind} · {new Date(e.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            {e.authorName} · {new Date(e.createdAt).toLocaleDateString()} · {e.status}
          </p>
          {e.kind === "poem" && resolvePoetryBackground(e) ? (
            <div
              className="mt-3 overflow-hidden rounded-xl border border-border bg-cover bg-center p-6 text-center shadow-inner"
              style={{
                backgroundImage: resolvePoetryBackground(e)!.image,
                backgroundColor: resolvePoetryBackground(e)!.color,
              }}
            >
              <div
                className="rounded-lg p-4"
                style={{
                  backgroundColor: `rgba(0,0,0,${overlayOpacity(resolvePoetryBackground(e)!.brightness)})`,
                }}
              >
                {e.title ? (
                  <h2 className="break-words text-xl font-bold text-white">{e.title}</h2>
                ) : null}
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white">
                  {e.body}
                </p>
                <p className="mt-4 text-xs text-white/80">— {e.authorName}</p>
              </div>
            </div>
          ) : (
            <>
              {e.title ? <h2 className="mt-2 break-words text-lg font-bold">{e.title}</h2> : null}
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{e.body}</p>
            </>
          )}
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-primary">
            {e.category ? <span>#{e.category}</span> : null}
            {e.language ? <span>{e.language}</span> : null}
          </div>
          {e.endsAt ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Closes {new Date(e.endsAt).toLocaleString()}
            </p>
          ) : null}
          {e.winnerId ? (
            <p className="mt-2 break-all text-sm text-success">Winner · {e.winnerId}</p>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              title="Content actions"
              aria-label="Content actions"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {owned ? (
              <>
                <DropdownMenuItem onSelect={edit}>
                  <Pencil />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!safe}
                  onSelect={() => {
                    setDeleteError(false);
                    setDeleting(true);
                  }}
                >
                  <Trash2 />
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem onSelect={() => setReport(true)}>
              <Flag />
              Report
            </DropdownMenuItem>
            {admin ? (
              <>
                <DropdownMenuItem
                  disabled={!safe}
                  onSelect={() => run({ action: "publish", id: e.id })}
                >
                  Publish
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!safe}
                  onSelect={() => run({ action: "close", id: e.id })}
                >
                  Close
                </DropdownMenuItem>
                {e.kind === "competition" ? (
                  <DropdownMenuItem
                    disabled={!safe || !!e.winnerId}
                    onSelect={() => run({ action: "calculate-results", id: e.id })}
                  >
                    Calculate results
                  </DropdownMenuItem>
                ) : null}
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-border pt-3">
        <Button
          variant="ghost"
          size="sm"
          disabled={!safe}
          className={e.liked ? "text-highlight" : "text-muted-foreground"}
          aria-label={e.liked ? "Unlike" : "Like"}
          onClick={() => run({ action: "like", id: e.id })}
        >
          <Heart />
          {e.likes}
        </Button>
        <Button size="sm" variant="ghost" onClick={detail}>
          <MessageCircle />
          {e.comments}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Bookmark"
          aria-label="Bookmark"
          disabled={!safe}
          className={e.bookmarked ? "text-primary" : "text-muted-foreground"}
          onClick={() => run({ action: "bookmark", id: e.id })}
        >
          <Bookmark />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Share"
          aria-label="Share"
          onClick={async () => {
            setShareResult(null);
            const url = new URL(
              `/social/${{ post: "feed", poem: "poetry", confession: "confessions", competition: "competitions", community: "communities", live: "live-arena", announcement: "home" }[e.kind]}`,
              window.location.origin,
            );
            url.searchParams.set("entry", e.id);
            setShareUrl(url.href);
            const result = await shareEntry(url.href, e.title, {
              ...(navigator.share
                ? { share: (value: { url: string; title: string }) => navigator.share(value) }
                : {}),
              ...(navigator.clipboard
                ? { copy: (value: string) => navigator.clipboard.writeText(value) }
                : {}),
            });
            setShareResult(result);
          }}
        >
          <Share2 />
        </Button>
        {e.kind === "community" ? (
          e.member ? (
            <ConfirmAction
              title="Leave community?"
              description={`Leave ${e.title || "this community"}. You can request to join again later.`}
              disabled={!safe}
              onConfirm={() => run({ action: "leave", id: e.id })}
            >
              <Users />
              Leave
            </ConfirmAction>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={!safe}
              onClick={() => run({ action: "join", id: e.id })}
            >
              <Users />
              Join
            </Button>
          )
        ) : null}
        {e.kind === "competition" && e.status === "published" ? (
          <Button variant="outline" size="sm" disabled={!safe} onClick={detail}>
            <Trophy />
            Enter competition
          </Button>
        ) : null}
        {e.parentId && e.kind === "post" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={!safe || !canVote(Date.now(), e.endsAt, e.voted)}
            onClick={() => run({ action: "vote", id: e.id })}
          >
            <Trophy />
            {e.voted ? "Voted" : "Vote"} · {e.votes}
          </Button>
        ) : null}
      </div>
      {shareResult ? (
        <div className="mt-2 space-y-2">
          <p
            role={shareResult.ok ? "status" : "alert"}
            className={shareResult.ok ? "text-sm text-success" : "text-sm text-alert"}
          >
            {shareResult.message}
          </p>
          {!shareResult.ok ? (
            <Input
              aria-label="Share link"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.currentTarget.select()}
            />
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={deleting}
        onOpenChange={(value) => {
          if (!busy) setDeleting(value);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this content?</DialogTitle>
            <DialogDescription>This cannot be undone.</DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <p role="alert" className="text-sm text-alert">
              The content was not deleted. Please retry.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button
              disabled={!safe}
              onClick={async () => {
                if (await run({ action: "delete", id: e.id })) setDeleting(false);
                else setDeleteError(true);
              }}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={report} onOpenChange={setReport}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report content</DialogTitle>
            <DialogDescription>Send this content to the moderation queue.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="report-reason">Reason</Label>
          <Textarea
            id="report-reason"
            maxLength={500}
            value={reason}
            onChange={(v) => setReason(v.target.value)}
          />
          {reportError ? (
            <p role="alert" className="text-sm text-alert">
              The report was not submitted. Please retry.
            </p>
          ) : null}
          <Button
            disabled={!safe || reason.trim().length < 3}
            onClick={async () => {
              setReportError(false);
              if (await run({ action: "report", id: e.id, reason })) {
                setReport(false);
                setReason("");
              } else setReportError(true);
            }}
          >
            Submit report
          </Button>
        </DialogContent>
      </Dialog>
    </article>
  );
}
function ContentComposer({
  open,
  onOpenChange,
  mode,
  unified,
  entry,
  kind,
  available,
  busy,
  error,
  run,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: ComposeMode;
  unified: boolean;
  error: string | null;
  entry: SocialEntry | null;
  kind: EntryKind;
  available: boolean;
  busy: boolean;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) onOpenChange(value);
      }}
    >
      <DialogContent
        className={`max-h-[90dvh] overflow-y-auto ${unified ? "feed-composer-dialog max-w-xl rounded-2xl" : ""}`}
      >
        <DialogHeader className={unified ? "border-b border-border pb-3 text-center" : ""}>
          <DialogTitle className={unified ? "text-center" : ""}>
            {entry
              ? "Edit content"
              : kind === "confession"
                ? "Anonymous confession"
                : unified
                  ? "Create post"
                  : "Create content"}
          </DialogTitle>
          <DialogDescription className={unified ? "sr-only" : ""}>
            {kind === "confession"
              ? "Your identity is not included with the published confession."
              : unified
                ? "Share with the Yaarzo community."
                : "Save your contribution to Yaarzo."}
          </DialogDescription>
        </DialogHeader>
        {unified ? (
          <FeedComposer
            key={`${mode}:${open}`}
            initialMode={mode}
            available={available}
            busy={busy}
            actionError={error}
            run={run}
          />
        ) : (
          <ComposeForm
            key={`${entry?.id ?? kind}:${mode}:${open}`}
            mode={mode}
            entry={entry}
            kind={kind}
            available={available}
            busy={busy}
            actionError={error}
            run={run}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
const feelings = [
  ["😊", "happy"],
  ["🥰", "loved"],
  ["😢", "sad"],
  ["🤩", "excited"],
  ["😌", "relaxed"],
  ["🙏", "grateful"],
  ["😤", "motivated"],
  ["😴", "tired"],
] as const;
function ComposeForm({
  mode,
  entry,
  kind,
  available,
  busy,
  actionError,
  run,
}: {
  mode: ComposeMode;
  entry: SocialEntry | null;
  kind: EntryKind;
  available: boolean;
  busy: boolean;
  actionError: string | null;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [category, setCategory] = useState(entry?.category ?? "");
  const [language, setLanguage] = useState(entry?.language ?? "");

  const [start, setStart] = useState(localDateTime(entry?.startsAt));
  const [end, setEnd] = useState(localDateTime(entry?.endsAt));
  const [error, setError] = useState<string | null>(null);
  const [feeling, setFeeling] = useState<string | null>(null);
  const [background, setBackground] = useState<string | null>(entry?.backgroundId ?? null);
  const chat = useOptionalChat();
  const authorName = entry?.authorName ?? (chat && chat.me.kind !== "none" ? chat.me.name : "You");
  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const startsAt = start ? isoDateTime(start) : null;
    const endsAt = end ? isoDateTime(end) : null;
    if ((start && !startsAt) || (end && !endsAt)) {
      setError("Enter valid opening and closing times.");
      return;
    }
    const value = {
      action: entry ? ("edit" as const) : ("create" as const),
      kind,
      title,
      body: feeling ? `${body.trim()}\n\n— feeling ${feeling}` : body,
      category,
      language,
      ...(kind === "poem" ? { backgroundId: background } : {}),
      ...(entry ? { id: entry.id } : {}),
      ...(startsAt ? { startsAt } : {}),
      ...(endsAt ? { endsAt } : {}),
    };
    const checked = actionSchema.safeParse({ ...value, requestId: crypto.randomUUID() });
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Check the content.");
      return;
    }
    run(value);
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {mode === "photo" ? (
        <p
          role="status"
          className="rounded-md border border-border bg-secondary/40 p-3 text-xs text-muted-foreground"
        >
          Adding photos and videos to posts isn't available yet. Media storage for posts still needs
          to be turned on. You can publish a text post now.
        </p>
      ) : null}
      {mode === "feeling" ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">How are you feeling?</legend>
          <div className="flex flex-wrap gap-2">
            {feelings.map(([emoji, name]) => {
              const label = `${emoji} ${name}`;
              return (
                <Button
                  key={name}
                  type="button"
                  size="sm"
                  variant={feeling === label ? "default" : "secondary"}
                  aria-pressed={feeling === label}
                  onClick={() => setFeeling(feeling === label ? null : label)}
                >
                  {label}
                </Button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Your feeling is added to the end of your post text.
          </p>
        </fieldset>
      ) : null}
      <Label htmlFor="content-title">Title</Label>
      <Input
        id="content-title"
        maxLength={160}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Label htmlFor="content-body">{kind === "poem" ? "Poetry" : "Content"}</Label>
      <Textarea
        id="content-body"
        required
        maxLength={5000}
        rows={7}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="content-category">Category</Label>
          <Input
            id="content-category"
            maxLength={40}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="content-language">Language</Label>
          <Input
            id="content-language"
            maxLength={40}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          />
        </div>
      </div>
      {kind === "poem" ? (
        <>
          <PoetryPreview
            background={findPoetryBackground(background)}
            title={title}
            body={body}
            authorName={authorName}
            category={category}
            language={language}
          />
          <PoetryBackgroundGallery value={background} onChange={setBackground} />
        </>
      ) : null}
      {kind === "competition" ? (
        <>
          <Label htmlFor="content-start">Opening time</Label>
          <Input
            id="content-start"
            type="datetime-local"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <Label htmlFor="content-end">Closing time</Label>
          <Input
            id="content-end"
            type="datetime-local"
            required
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </>
      ) : null}
      {!available ? (
        <p className="text-sm text-muted-foreground">
          Saving is unavailable until this service is enabled.
        </p>
      ) : null}
      {error || actionError ? (
        <p role="alert" className="text-sm text-alert">
          {error || actionError}
        </p>
      ) : null}
      <Button type="submit" disabled={!available || busy}>
        {busy ? (entry ? "Saving…" : "Publishing…") : entry ? "Save" : "Publish"}
      </Button>
    </form>
  );
}
function EntryConversation({
  id,
  section,
  userId,
  revision,
  admin,
  busy,
  error,
  run,
}: {
  id: string;
  section: string;
  userId: string;
  revision: number;
  admin: boolean;
  busy: boolean;
  error: string | null;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
}) {
  const load = useServerFn(getSocialPage);
  const [body, setBody] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const { data } = useSuspenseQuery({
    queryKey: ["social", userId, revision, section, "detail", id, page],
    queryFn: () =>
      load({
        data: { section, search: "", page, filter: "all", period: "all", admin, entryId: id },
      }),
    retry: false,
  });
  const entry = data.entries.find((e) => e.id === id);
  return (
    <div className="space-y-4">
      {entry ? (
        <div>
          <h2 className="font-bold">{entry.title}</h2>
          <p className="whitespace-pre-wrap break-words text-sm">{entry.body}</p>
        </div>
      ) : null}
      {data.message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {data.message}
        </p>
      ) : null}
      {entry?.kind === "community" ? (
        <CommunityDetail entry={entry} data={data} userId={userId} busy={busy} run={run} />
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {data.ready && !entry ? (
        <p role="status" className="text-sm text-muted-foreground">
          This content is no longer available or you do not have access.
        </p>
      ) : null}
      {data.ready &&
      entry &&
      !data.comments.length &&
      entry.kind !== "competition" &&
      entry.kind !== "community" ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : null}
      {data.comments.map((c) => (
        <article key={c.id} className={`border-l-2 border-border pl-3 ${c.parentId ? "ml-4" : ""}`}>
          {c.parentId ? (
            <p className="text-xs text-muted-foreground">
              Reply to{" "}
              {data.comments.find((parent) => parent.id === c.parentId)?.authorName ??
                "an earlier comment"}
            </p>
          ) : null}
          <h3 className="text-sm font-semibold">{c.authorName}</h3>
          <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={!data.ready || busy || entry?.status !== "published"}
              onClick={() => setReply(c.id)}
            >
              Reply
            </Button>
            {c.authorId === userId ? (
              <ConfirmAction
                title="Delete comment?"
                description="This cannot be undone."
                disabled={busy || !data.ready}
                onConfirm={() => run({ action: "delete-comment", id: c.id })}
              >
                Delete
              </ConfirmAction>
            ) : null}
          </div>
        </article>
      ))}
      {data.entries
        .filter((e) => e.parentId === id)
        .map((e) => (
          <article key={e.id} className="border-t border-border py-3">
            <h3 className="font-semibold">{e.authorName}</h3>
            <p className="whitespace-pre-wrap break-words text-sm">{e.body}</p>
            <Button
              variant="outline"
              size="sm"
              disabled={
                busy ||
                !data.ready ||
                e.authorId === userId ||
                entry?.status !== "published" ||
                (entry.startsAt !== null && Date.now() < Date.parse(entry.startsAt)) ||
                !canVote(Date.now(), e.endsAt, e.voted)
              }
              onClick={() => run({ action: "vote", id: e.id })}
            >
              <Trophy />
              {e.voted ? "Voted" : "Vote"} · {e.votes}
            </Button>
          </article>
        ))}
      <div className="flex justify-between">
        <Button variant="outline" disabled={!page} onClick={() => setPage((p) => p - 1)}>
          <ArrowLeft />
          Previous
        </Button>
        <span className="text-xs">Page {page + 1}</span>
        <Button variant="outline" disabled={!data.hasMore} onClick={() => setPage((p) => p + 1)}>
          Next
          <ArrowRight />
        </Button>
      </div>
      {entry && entry.kind !== "community" ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const saved = await run({
              action: entry?.kind === "competition" ? "submit" : "comment",
              id,
              body,
              ...(reply ? { parentId: reply } : {}),
            });
            if (saved) {
              setBody("");
              setReply(null);
            }
          }}
          className="space-y-2"
        >
          {reply ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setReply(null)}>
              <X />
              Cancel reply to{" "}
              {data.comments.find((comment) => comment.id === reply)?.authorName ?? "comment"}
            </Button>
          ) : null}
          <Label htmlFor="comment-body">
            {entry?.kind === "competition" ? "Your submission" : "Comment"}
          </Label>
          <Textarea
            id="comment-body"
            value={body}
            maxLength={5000}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button
            disabled={
              !data.ready ||
              busy ||
              !body.trim() ||
              entry.status !== "published" ||
              (entry.kind === "competition" &&
                (!entry.endsAt ||
                  Date.now() >= Date.parse(entry.endsAt) ||
                  (!!entry.startsAt && Date.now() < Date.parse(entry.startsAt)) ||
                  data.entries.some(
                    (submission) =>
                      submission.parentId === entry.id && submission.authorId === userId,
                  )))
            }
          >
            Submit
          </Button>
        </form>
      ) : null}
    </div>
  );
}
function ProfileEditor({
  profile,
  onSaved,
  revision,
}: {
  profile: SocialProfile | undefined;
  onSaved: () => void;
  revision: number;
}) {
  const save = useServerFn(saveChatProfile);
  const checkName = useServerFn(checkOwnUsername);
  const [nameAvailability, setNameAvailability] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = useSocialIdentity();
  const ref = useRef(current);
  ref.current = current;
  if (!profile)
    return <p className="text-sm text-muted-foreground">Your profile could not be found.</p>;
  return (
    <form
      key={profile.id}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = new FormData(e.currentTarget);
        const displayName = String(form.get("name") ?? "").trim();
        const username = String(form.get("username") ?? "").trim();
        if (!displayName || (username && !usernameSchema.safeParse(username).success)) {
          setError(
            username && !usernameSchema.safeParse(username).success
              ? "Use an available, non-reserved username (2–40 letters, numbers or underscores)."
              : "Enter a display name.",
          );
          setSaved(false);
          return;
        }
        setBusy(true);
        setError(null);
        setSaved(false);
        try {
          const gender = form.get("gender");
          const r = await save({
            data: {
              displayName,
              username: username || null,
              bio: String(form.get("bio")),
              gender:
                gender === "male" || gender === "female" || gender === "other" ? gender : null,
            },
          });
          if (ref.current.id !== profile.id || ref.current.revision !== revision) return;
          if (!r.ok) {
            setError(r.error);
            return;
          }
          setSaved(true);
          onSaved();
        } catch {
          if (ref.current.id === profile.id && ref.current.revision === revision)
            setError("Your profile could not be saved. Please retry.");
        } finally {
          if (ref.current.id === profile.id && ref.current.revision === revision) setBusy(false);
        }
      }}
      className="social-profile max-w-xl space-y-3"
    >
      <XpSummary xp={profile.xp} />
      <ProfileImages userId={profile.id} onUploaded={onSaved} revision={revision} />
      <Label htmlFor="profile-name">Display name</Label>
      <Input id="profile-name" name="name" defaultValue={profile.name} required maxLength={40} />
      <Label htmlFor="profile-username">Username</Label>
      <Input
        id="profile-username"
        name="username"
        defaultValue={profile.username ?? ""}
        onBlur={(e) => { const value = usernameSchema.safeParse(e.target.value); if (!value.success) { setNameAvailability(value.error.issues[0]?.message ?? "Check your username."); return; } void checkName({ data: value.data }).then((r) => setNameAvailability(r.available ? "Username is available." : "This username is unavailable.")).catch(() => setNameAvailability("Availability could not be checked.")); }}
        pattern="[A-Za-z0-9_]{2,40}"
        minLength={2}
        maxLength={40}
      />
      <Button type="button" variant="link" onClick={() => document.getElementById("profile-username")?.focus()}>Edit Username</Button>
      {nameAvailability ? <p role="status" className="text-xs text-muted-foreground">{nameAvailability}</p> : null}
      <Label htmlFor="profile-bio">Bio</Label>
      <Textarea id="profile-bio" name="bio" maxLength={280} defaultValue={profile.bio ?? ""} />
      <input type="hidden" name="gender" value={profile.gender ?? ""} />
      <p className="text-xs text-muted-foreground">
        Profile visibility follows your existing account access rules. Upload your avatar and
        cover image in the profile images section above; your avatar appears across the whole app.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">
          Profile saved.
        </p>
      ) : null}
      <Button disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button>
    </form>
  );
}
function ProfileImages({
  userId,
  onUploaded,
  revision,
}: {
  userId: string;
  onUploaded: () => void;
  revision: number;
}) {
  const upload = useServerFn(uploadProfileImage);
  const clear = useServerFn(clearProfileImage);
  const load = useServerFn(getMyProfileImages);
  const [images, setImages] = useState<{ avatar: string | null; cover: string | null } | null>(null);
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const ref = useRef({ id: userId, revision });
  ref.current = { id: userId, revision };
  const alive = () => ref.current.id === userId && ref.current.revision === revision;

  useEffect(() => {
    let cancelled = false;
    void load()
      .then((r) => {
        if (!cancelled && alive()) setImages(r.ok ? r.data : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [load, userId, revision]);

  async function pick(slot: "avatar" | "cover", file: File | undefined | null) {
    if (!file || uploading) return;
    setError(null);
    setUploading(slot);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("slot", slot);
      const r = await upload({ data: form });
      if (!alive()) return;
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setImages((prev) => (prev ? { ...prev, [slot]: r.data.url } : prev));
      onUploaded();
    } catch {
      if (alive()) setError("Your image could not be uploaded. Please retry.");
    } finally {
      if (alive()) setUploading(null);
    }
  }

  async function remove(slot: "avatar" | "cover") {
    if (uploading || !images) return;
    setError(null);
    setUploading(slot);
    try {
      const r = await clear({
        data: {
          slot,
          currentPath: slot === "avatar" ? images.avatar : images.cover,
        },
      });
      if (!alive()) return;
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setImages((prev) => (prev ? { ...prev, [slot]: null } : prev));
      onUploaded();
    } catch {
      if (alive()) setError("Your profile could not be updated. Please retry.");
    } finally {
      if (alive()) setUploading(null);
    }
  }

  const avatarUrl = profileImageUrl(images?.avatar);
  const coverUrl = profileImageUrl(images?.cover);
  const busy = uploading !== null;
  const busyLabel = uploading === "avatar" ? "Saving avatar…" : "Saving cover…";

  return (
    <section className="space-y-4" aria-label="Profile images">
      <h4 className="text-sm font-semibold">Profile images</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <div className="mx-auto flex size-24 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Your avatar" className="size-full object-cover" />
            ) : (
              <span className="text-xs text-muted-foreground">No avatar</span>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={busy}
              onClick={() => avatarInput.current?.click()}
            >
              <ImagePlus className="size-4" />
              {uploading === "avatar" ? busyLabel : "Upload avatar"}
            </Button>
            <input
              ref={avatarInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void pick("avatar", e.target.files?.[0])}
              disabled={busy}
            />
            {avatarUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void remove("avatar")}
              >
                <X className="size-4" />
                Remove
              </Button>
            ) : null}
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex h-24 items-center justify-center overflow-hidden rounded-xl border border-border bg-secondary">
            {coverUrl ? (
              <img src={coverUrl} alt="Your cover" className="size-full object-cover" />
            ) : (
              <span className="text-xs text-muted-foreground">No cover image</span>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={busy}
              onClick={() => coverInput.current?.click()}
            >
              <ImagePlus className="size-4" />
              {uploading === "cover" ? busyLabel : "Upload cover"}
            </Button>
            <input
              ref={coverInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void pick("cover", e.target.files?.[0])}
              disabled={busy}
            />
            {coverUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void remove("cover")}
              >
                <X className="size-4" />
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-alert">
          {error}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Images must be PNG, JPEG or WebP (max 3 MB). Your avatar shows across the whole app and
        your cover image shows on your profile.
      </p>
    </section>
  );
}

function NotificationPreferences({
  data,
  run,
  busy,
}: {
  data: SocialPage;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
  busy: boolean;
}) {
  return (
    <div className="space-y-3 border-t border-border pt-5">
      <h2 className="font-semibold">Notification preferences</h2>
      <NotificationSettings />
      {["friend_requests", "messages", "feed", "competitions", "announcements"].map((key) => (
        <div key={key} className="flex items-center justify-between gap-3">
          <Label htmlFor={`pref-${key}`} className="capitalize">
            {key.replaceAll("_", " ")}
          </Label>
          <Switch
            id={`pref-${key}`}
            checked={data.preferences[key] ?? true}
            disabled={!data.ready || busy}
            onCheckedChange={(v) =>
              run({ action: "preferences", preferences: { [key]: v } })
            }
          />
        </div>
      ))}
    </div>
  );
}
function XpView({
  data,
  admin,
  run,
  busy,
}: {
  data: SocialPage;
  admin: boolean;
  run: (v: Omit<SocialAction, "requestId">) => Promise<boolean>;
  busy: boolean;
}) {
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      {data.ready ? <XpSummary xp={data.xp} /> : null}
      {data.ready ? (
        <div className="grid gap-4">
          <div className="xp-summary grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-lg border border-primary/30 p-5">
            <span className="flex size-14 items-center justify-center rounded-lg border border-primary/40 bg-primary/10 text-primary">
              <Trophy className="size-7" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Total XP</p>
              <p className="text-3xl font-extrabold text-amber">{data.xp.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground">
                {data.transactions.length} recent{" "}
                {data.transactions.length === 1 ? "entry" : "entries"}
              </p>
            </div>
          </div>
        </div>
      ) : null}
      {data.ready && data.transactions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <Trophy className="mx-auto mb-3 size-6 text-primary" />
          <p className="text-sm font-semibold">No XP activity yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Recorded XP awards and adjustments will appear here. Not every activity awards XP.
          </p>
        </div>
      ) : null}
      {data.transactions.length > 0 ? (
        <div className="xp-history overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                <th>Date</th>
                <th>Reason</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.map((t) => (
                <tr key={t.id} className="border-b border-border">
                  <td className="whitespace-nowrap">
                    {new Date(t.createdAt).toLocaleDateString()}
                  </td>
                  <td className="min-w-32 break-words">{t.reason}</td>
                  <td className="whitespace-nowrap text-right">
                    {t.amount > 0 ? "+" : ""}
                    {t.amount} {t.currency}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {admin ? (
        <form
          className="max-w-lg space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setFormError(null);
            const draft = { action: "adjust-xp" as const, targetUserId: target, amount, reason };
            const checked = actionSchema.safeParse({ ...draft, requestId: crypto.randomUUID() });
            if (!checked.success) {
              setFormError(
                checked.error.issues[0]?.message ?? "Choose a user and enter a valid adjustment.",
              );
              return;
            }
            if (await run(draft)) {
              setAmount(0);
              setReason("");
            } else setFormError("The XP adjustment was not recorded. Please retry.");
          }}
        >
          <h2 className="font-semibold">Audited XP adjustment</h2>
          <Label htmlFor="xp-user">User ID</Label>
          <ProfilePicker value={target} onChange={setTarget} />
          <Label htmlFor="xp-amount">Amount</Label>
          <Input
            id="xp-amount"
            type="number"
            step={1}
            min={-1000000}
            max={1000000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <Label htmlFor="xp-reason">Reason</Label>
          <Textarea
            id="xp-reason"
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {formError ? (
            <p role="alert" className="text-sm text-alert">
              {formError}
            </p>
          ) : null}
          <Button disabled={!data.ready || busy || amount === 0 || !target}>
            Record adjustment
          </Button>
        </form>
      ) : null}
    </div>
  );
}
