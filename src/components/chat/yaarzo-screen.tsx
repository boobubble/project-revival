import { AiDmAssistant } from "@/components/ai-social/dm-assistant";
import { useDmReturnContext } from "@/hooks/use-dm-return-context";
import { GamesHub } from "@/components/games/games-hub";
import { BrandLogo } from "@/components/branding/brand-logo";
import { MemberXp, useMemberXp } from "@/components/social/member-xp";
import { levelFromXp, tierForLevel } from "@/lib/social/competitions";
import {
  MOCK_MESSAGES_TODAY,
  mockProfileStats,
  mockXpFor,
  THEME_MOCK,
} from "@/lib/chat/theme-mock";
import { getNotificationState } from "@/lib/notifications/notification.functions";
import { badgeLabel, qualifyingUnread } from "@/lib/notifications/notification-state";
import { ThemeIcon } from "@/components/theme/theme-provider";
import { MessageSearch } from "./message-search";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Compass,
  Crown,
  HeartHandshake,
  CircleUser,
  PanelLeft,
  MessageCircle,
  MoreHorizontal,
  PenLine,
  Radio,
  Search,
  Send,
  MessageCircleMore,
  Settings,
  Plus,
  ChevronDown,
  Trophy,
  Gamepad2,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChatProvider, useChat } from "@/components/chat/chat-context";
import {
  ChatAccountCard,
  ChatComposer,
  ChatAvatar,
  ChatFeed,
  MembersList,
  ProfileAccount,
  RoomChips,
} from "@/components/chat/chat-parts";
import { openChatDm } from "@/lib/chat/chat.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getBrandingAccess } from "@/lib/branding.functions";
import { useSocialIdentity } from "@/lib/social/identity";
import { RoomTools, ProfileSettings } from "@/components/chat/chat-tools";
import { RoomManager } from "@/components/chat/room-manager";
import { ChatSafety } from "@/components/chat/chat-safety";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { CommunityWorkspace } from "@/components/social/workspace";
import { sectionLabels, type SocialSection } from "@/lib/social/contracts";
import { useOperationFence } from "@/lib/chat/operation-fence";
import { useChatAuthState } from "./auth-state";
import { useChatNotifications } from "@/hooks/use-chat-notifications";
import type { ChatPresence } from "@/lib/chat/chat.functions";
import { getChatTheme } from "@/lib/chat-themes";
import { useChatTheme } from "./chat-theme-context";
import { ChatThemePicker } from "./chat-theme-picker";
import { ChatThemeIcon } from "./chat-theme-icons";
import { ChatActionIcon } from "./chat-action-icon";
import {
  InsightPanel,
  PremiumProfile,
  RoomHero,
  useSocialPage,
} from "./premium-panels";

type NavItem = {
  label: string;
  icon: LucideIcon;
  tone?: "violet" | "pink" | "cyan" | "amber" | "green";
};

const primaryNavigation: NavItem[] = [
  { label: "Chatrooms", icon: MessageCircle, tone: "cyan" },
  { label: "Feed", icon: Compass, tone: "amber" },
  { label: "Find Friends", icon: UserPlus, tone: "violet" },
  { label: "AI Friends & Creativity", icon: PenLine, tone: "violet" },
  { label: "Poetry / Shayari", icon: PenLine, tone: "violet" },
  { label: "Competitions", icon: Trophy, tone: "amber" },
  { label: "Mini Games", icon: Gamepad2, tone: "violet" },
  { label: "Confessions", icon: HeartHandshake, tone: "pink" },
  { label: "Live Arena", icon: Radio, tone: "pink" },
  { label: "Leaderboard", icon: Crown, tone: "amber" },
];

const personalNavigation: NavItem[] = [
  { label: "Friend Requests", icon: UserPlus, tone: "violet" },
  { label: "Direct Messages", icon: MessageCircleMore, tone: "cyan" },
  { label: "Notifications", icon: Bell, tone: "pink" },
  { label: "My Profile", icon: CircleUser, tone: "violet" },
];

/**
 * Real, live badges for the social nav rows — no mock counts.
 *  · "Direct Messages" → live DM unread total from the chat context.
 *  · "Feed" / "Friend Requests" / "Notifications" → the account's own unread
 *    notification counts (same source the tab icon uses), 60s poll.
 * Each value is null while the data is empty so the row renders no badge.
 */
function useNavBadges(): Record<string, string | null> {
  const { me, conversations } = useChat();
  const { id, revision } = useSocialIdentity();
  const load = useServerFn(getNotificationState);
  const social = useQuery({
    queryKey: ["social", id, revision, "notification-state"],
    queryFn: () => load(),
    enabled: !!id,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
  });
  const counts = social.data?.counts;
  const dmUnread =
    me.kind === "none" ? 0 : conversations.reduce((sum, c) => sum + (c.unread ?? 0), 0);
  return {
    Feed: badgeLabel(counts?.feed ?? 0),
    "Friend Requests": badgeLabel(counts?.friend_requests ?? 0),
    "Direct Messages": badgeLabel(dmUnread),
    Notifications: badgeLabel(qualifyingUnread(social.data)),
  };
}

function Brand({ className }: { className?: string | undefined }) {
  const definition = getChatTheme(useChatTheme().theme);
  return (
    <div className={`flex h-[68px] items-center gap-2.5 border-b border-sidebar-border px-3.5 ${className ?? ""}`}>
      <BrandLogo compact />
      <div className="min-w-0">
        <div className="font-display text-[19px] font-extrabold leading-none text-foreground">
          Yaarzo
        </div>
        <div className="chat-brand-edition mt-1 truncate text-[8px] font-bold uppercase text-muted-foreground">
          {definition.roomKicker}
        </div>
      </div>
      <MoreHorizontal className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}

function ChatroomQuickSearch({
  onSelectMember,
}: {
  onSelectMember: (member: ChatPresence) => void;
}) {
  const { rooms, presence, me, setTarget } = useChat();
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase();
  const searchableRooms = rooms.filter(
    (room) =>
      (room.visibility === "public" || room.isMember) &&
      (me.kind !== "none" || room.allowGuests) &&
      (!normalized || `${room.name} ${room.topic ?? ""} ${room.description ?? ""}`.toLocaleLowerCase().includes(normalized)),
  );
  const searchablePeople = presence.filter(
    (member) => normalized && member.name.toLocaleLowerCase().includes(normalized),
  );

  return (
    <div className="chatroom-quick-search relative px-2.5 pb-2">
      <label className="relative block">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label="Search rooms and online members"
          placeholder="Search rooms or people…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-9 border-sidebar-border bg-background/55 pl-8 text-[10px]"
        />
      </label>
      {normalized ? (
        <div className="chatroom-quick-results absolute inset-x-2.5 top-full z-30 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-2xl">
          {searchableRooms.length ? (
            <div>
              <p className="px-2 py-1 text-[9px] font-bold text-muted-foreground">Rooms</p>
              {searchableRooms.slice(0, 5).map((room) => (
                <button
                  type="button"
                  key={room.id}
                  role="option"
                  aria-selected={false}
                  className="chatroom-quick-result flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-accent"
                  onClick={() => {
                    setTarget({ roomId: room.id, conversationId: null, title: room.name });
                    setQuery("");
                  }}
                >
                  <MessageCircleMore className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{room.name}</span>
                </button>
              ))}
            </div>
          ) : null}
          {searchablePeople.length ? (
            <div>
              <p className="px-2 py-1 text-[9px] font-bold text-muted-foreground">Online now</p>
              {searchablePeople.slice(0, 5).map((member) => (
                <button
                  type="button"
                  key={member.key}
                  role="option"
                  aria-selected={false}
                  className="chatroom-quick-result flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-accent"
                  onClick={() => {
                    onSelectMember(member);
                    setQuery("");
                  }}
                >
                  <ChatAvatar
                    name={member.name}
                    guest={member.isGuest}
                    avatarUrl={member.avatarUrl}
                    className="size-7"
                  />
                  <span className="min-w-0 flex-1 truncate">{member.name}</span>
                  <span className="size-1.5 shrink-0 rounded-full bg-success" aria-label="Online" />
                </button>
              ))}
            </div>
          ) : null}
          {!searchableRooms.length && !searchablePeople.length ? (
            <p className="px-2 py-3 text-[10px] text-muted-foreground">No rooms or online people match.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Navigation({ active, onSelect }: { active: string; onSelect: (label: string) => void }) {
  const badges = useNavBadges();
  const renderItem = ({ label, icon: Icon, tone = "violet" }: NavItem) => {
    const selected = active === label;
    const badge = badges[label];
    return (
      <Button
        key={label}
        variant="ghost"
        aria-label={label}
        onClick={() => onSelect(label)}
        className={`nav-row h-8 w-full justify-start gap-2.5 rounded-md px-2.5 text-xs font-semibold ${selected ? "active-glow bg-sidebar-accent text-sidebar-primary" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`}
      >
        <ChatActionIcon icon={Icon} purpose={label} className={`nav-icon nav-icon-${tone} ${selected ? "is-selected" : ""}`} />
        <span className="truncate">{label}</span>
        {badge ? (
          <span className="ml-auto rounded-full bg-alert px-2 py-0.5 text-[10px] text-alert-foreground shadow-alert">
            {badge}
          </span>
        ) : null}
      </Button>
    );
  };

  return (
    <nav
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-2.5 scrollbar-none"
      aria-label="Yaarzo navigation"
    >
      <div className="space-y-0.5">
        {primaryNavigation.slice(0, 4).map(renderItem)}
        <p className="px-2.5 pb-1 pt-3 text-[9px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Community</p>
        {primaryNavigation.slice(4).map(renderItem)}
      </div>
      <div className="mt-3 border-t border-sidebar-border pt-2">
        <p className="px-2.5 pb-1 text-[9px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Social</p>
        {personalNavigation.map(renderItem)}
      </div>
    </nav>
  );
}

function LeftSidebar({
  active,
  onSelect,
  mobile,
  onClose,
  onOpenProfile,
  onCreatePost,
  onSelectMember,
}: {
  onCreatePost?: () => void;
  active: string;
  onSelect: (label: string) => void;
  mobile?: boolean;
  onClose?: () => void;
  onOpenProfile?: () => void;
  onSelectMember: (member: ChatPresence) => void;
}) {
  const { me } = useChat();
  const { theme } = useChatTheme();
  const chatrooms = active === "Chatrooms";
  const feed = true;
  const roomBrowser = chatrooms && (theme === "discord" || theme === "whatsapp" || theme === "gaming_arena" || theme === "gta_city_nights" || theme === "haunted_nights");
  const roomBrowserTitle = theme === "discord" ? "Text channels" : theme === "whatsapp" ? "Chats" : theme === "gta_city_nights" ? "City districts" : theme === "haunted_nights" ? "Haunted halls" : "Arena rooms";
  return (
    <aside
      className={`${feed ? "feed-sidebar" : ""} ${mobile ? "flex" : "hidden lg:flex"} premium-panel h-full w-[224px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar`}
    >
      {chatrooms ? (
        mobile ? <div className="flex justify-end px-2 pt-1">
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close menu" className="size-11"><X /></Button>
        </div> : null
      ) : <div className="chat-sidebar-brand relative">
        {feed ? (
          <div className="flex min-h-24 items-center gap-3 px-5 py-4">
            <span className="profile-ring flex size-11 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-sm font-bold text-primary">
              {me.kind === "none" ? <ChatActionIcon icon={CircleUser} purpose="Profile" /> : me.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">
                {me.kind === "none" ? "Your profile" : me.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {me.kind === "none" ? "Not signed in" : "Yaarzo member"}
              </p>
            </div>
          </div>
        ) : (
          <Brand />
        )}
        {mobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="absolute right-3 top-3 text-muted-foreground"
            aria-label="Close menu"
          >
            <X />
          </Button>
        ) : null}
      </div>}
      {chatrooms ? <ChatroomQuickSearch onSelectMember={onSelectMember} /> : null}
      {roomBrowser ? (
        <section className="chat-room-browser" aria-label={roomBrowserTitle}>
          <div className="chat-room-browser-heading">
            <span>{roomBrowserTitle}</span>
            <Plus className="size-3.5" aria-hidden="true" />
          </div>
          <div className="chat-room-browser-list">
            <RoomChips showDms={false} />
          </div>
        </section>
      ) : null}
      <Navigation active={active} onSelect={onSelect} />
      <div className="space-y-2 border-t border-sidebar-border p-2.5">
        {feed && me.kind === "user" ? (
          <Button onClick={onCreatePost} className="h-11 w-full">
            <Plus />
            Create Post
          </Button>
        ) : (
          <ChatAccountCard onOpenProfile={onOpenProfile} />
        )}
      </div>
    </aside>
  );
}

function MembersPanel({
  onClose,
  onOpenDm,
  onSelectMember,
  selectedMemberKey,
}: {
  onClose: () => void;
  onOpenDm: (userId: string, name: string) => void;
  onSelectMember?: ((member: ChatPresence) => void) | undefined;
  selectedMemberKey?: string | null | undefined;
}) {
  const { presence } = useChat();
  const definition = getChatTheme(useChatTheme().theme);
  return (
    <aside className="chat-members-panel premium-panel flex h-full w-[224px] shrink-0 flex-col border-l border-border bg-card">
      <header className="chat-members-header flex h-[60px] items-center justify-between gap-2 border-b border-border px-3.5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="shrink-0 text-[13px] font-extrabold text-foreground">{definition.membersTitle}</h2>
          <p className="chat-members-count min-w-0 truncate text-[10px] font-bold text-muted-foreground">
            {presence.length} online
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close members"
          title="Close members"
          className="shrink-0 text-muted-foreground"
        >
          <X />
        </Button>
      </header>
      <MembersList
        onOpenDm={onOpenDm}
        onSelectMember={onSelectMember}
        selectedMemberKey={selectedMemberKey}
      />
    </aside>
  );
}

function ProfilePanel({
  onClose,
  initialMode,
}: {
  onClose: () => void;
  initialMode?: "guest" | "signin" | "signup" | undefined;
}) {
  const { me } = useChat();
  const showPremium = me.kind === "user";
  return (
    <aside className="chat-profile-panel premium-panel flex h-full w-[300px] max-w-[88vw] shrink-0 flex-col border-l border-border bg-sidebar">
      {showPremium ? (
        <PremiumProfile onClose={onClose} />
      ) : (
        <>
          <header className="flex h-[60px] shrink-0 items-center justify-between border-b border-border px-3.5">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">My profile</p>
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
          </header>
          <div className="profile-glow flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 text-center">
            <div className="profile-ring relative mb-4 flex size-20 items-center justify-center overflow-hidden rounded-full border-2 border-highlight/70 bg-highlight/10 shadow-highlight">
              {me.kind === "none" ? (
                <CircleUser className="size-8 text-highlight" />
              ) : (
                me.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <ProfileAccount key={initialMode} initialMode={initialMode} />
          </div>
        </>
      )}
    </aside>
  );
}

function MemberProfilePanel({
  member,
  onClose,
  onMessage,
  canMessage,
}: {
  member: ChatPresence;
  onClose: () => void;
  onMessage: () => void;
  canMessage: boolean;
}) {
  const status = member.status.trim() || "Online";
  const xpQuery = useMemberXp(member.userId && !member.isGuest ? [member.userId] : []);
  const realXp =
    member.userId && !member.isGuest ? xpQuery.data?.[member.userId] : undefined;
  const xp =
    realXp ??
    (THEME_MOCK && !member.isGuest ? mockXpFor(member.userId ?? member.name) : undefined);
  const level = xp == null ? null : levelFromXp(xp).level;
  const tier = level == null ? null : tierForLevel(level);
  const statCards = THEME_MOCK ? mockProfileStats(member.userId ?? member.name) : [];
  return (
    <aside className="chat-member-profile-panel premium-panel flex h-full w-[280px] shrink-0 flex-col border-l border-border bg-sidebar" aria-label={`${member.name} profile`}>
      <header className="chat-member-profile-header flex h-[60px] items-center justify-between border-b border-border px-4">
        <p className="text-xs font-bold text-muted-foreground">Member profile</p>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close member profile"
          title="Close member profile"
          className="size-8 text-muted-foreground"
        >
          <X />
        </Button>
      </header>
      <div className="chat-member-profile-body flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 py-8 text-center">
        <ChatAvatar
          name={member.name}
          guest={member.isGuest}
          avatarUrl={member.avatarUrl}
          className="chat-member-profile-avatar size-24 text-lg"
        />
        <h2 className="mt-4 max-w-full truncate font-display text-lg font-bold text-foreground">
          {member.name}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {member.isGuest ? "Guest" : "Yaarzo member"}
        </p>
        {tier === "guardian" || tier === "vip" ? (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
            {level != null ? (
              <span className="chat-member-profile-level rounded-full px-2 py-0.5 text-[9px] font-extrabold">
                Level {level}
              </span>
            ) : null}
            <span className={`chat-member-profile-tier ${tier}`} data-tier={tier}>
              {tier === "guardian" ? "👑" : "⭐"} {tier === "guardian" ? "Guardian" : "VIP"}
            </span>
          </div>
        ) : null}
        <p className="chat-member-online-status mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-foreground">
          <span className="size-2 rounded-full bg-success" aria-hidden="true" />
          {status}
        </p>
        {statCards.length ? (
          <div className="mt-4 grid w-full grid-cols-2 gap-1.5">
            {statCards.map((s) => (
              <div key={s.label} className="chat-member-stat rounded-lg border border-border bg-card/60 px-2.5 py-2 text-left">
                <p className="text-sm font-extrabold text-foreground">{s.value}</p>
                <p className="text-[9px] text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
        ) : null}
        <div className="chat-member-profile-facts mt-5 w-full border-y border-border py-4 text-left">
          {!member.isGuest && member.userId ? <MemberXp userId={member.userId} /> : null}
          <p className="text-[10px] font-bold text-muted-foreground">Currently in</p>
          <p className="mt-1 text-sm font-semibold text-foreground">This room</p>
        </div>
        {canMessage ? (
          <Button onClick={onMessage} className="mt-5 h-10 w-full text-xs font-bold">
            <MessageCircleMore className="size-4" /> Message {member.name}
          </Button>
        ) : (
          <p className="mt-5 w-full text-left text-[11px] leading-5 text-muted-foreground">
            Direct messages are available between signed-in members.
          </p>
        )}
      </div>
    </aside>
  );
}

type PanelControls = {
  onToggleNav: () => void;
  onToggleMembers: () => void;
  onOpenMyProfile: () => void;
  navOpen: boolean;
  membersOpen: boolean;
  profileOpen: boolean;
  memberCount: number;
};

function EmptyChat({
  active,
  controls,
  openingDm,
  entryId,
  composeRequest,
  searchOpen,
  setSearchOpen,
  onOpenDm,
  onCloseDm,
}: {
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  composeRequest: number;
  active: string;
  controls: PanelControls;
  openingDm: boolean;
  entryId?: string | undefined;
  onOpenDm?: (() => void) | undefined;
  onCloseDm: () => void;
}) {
  const { target, rooms, connection, me, realtime, searchScope, presence } = useChat();
  const themeDefinition = getChatTheme(useChatTheme().theme);
  useEffect(() => setSearchOpen(false), [searchScope, active, setSearchOpen]);
  const gameSearch = useSearch({ strict: false });
  const isDm = active === "Direct Messages";
  const isChat = active === "Chatrooms" || isDm;
  const room = isChat && !isDm ? rooms.find((item) => item.id === target?.roomId) : undefined;
  const roomDescription = room?.topic || room?.description;
  const iconBtn =
    "size-8 text-muted-foreground data-[on=true]:bg-secondary data-[on=true]:text-primary";
  if (active === "Games")
    return (
      <GamesHub
        {...(typeof gameSearch["room"] === "string" ? { roomId: gameSearch["room"] } : {})}
        {...(typeof gameSearch["invite"] === "string" ? { invitation: gameSearch["invite"] } : {})}
        {...(typeof gameSearch["game"] === "string" ? { game: gameSearch["game"] } : {})}
        {...(typeof gameSearch["tab"] === "string" ? { tab: gameSearch["tab"] } : {})}
        {...(typeof gameSearch["page"] === "number" ? { page: gameSearch["page"] } : {})}
      />
    );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header
        className={`${!isChat ? "feed-subheader" : "chat-room-toolbar"} premium-panel grid h-[60px] shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-card/80 px-2.5 lg:h-[68px] lg:px-3.5`}
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={controls.onToggleNav}
          data-on={controls.navOpen}
          aria-label="Toggle navigation"
          title="Toggle navigation"
          className={`${iconBtn} ${isChat ? "chat-secondary-nav" : ""}`}
        >
          <PanelLeft />
        </Button>
        <div className="min-w-0 flex-1">
          {active === "Chatrooms" ? (
            <RoomHero
              room={room ? { name: room.name, visibility: room.visibility } : undefined}
              online={presence.length}
              realtime={realtime}
              messagesToday={THEME_MOCK ? MOCK_MESSAGES_TODAY : undefined}
            />
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-2 shrink-0 rounded-full bg-success shadow-brand" />
              <div className="min-w-0">
                <h1 className="truncate text-[13px] font-extrabold text-foreground">
                  {isChat
                    ? isDm
                      ? target?.conversationId
                        ? target.title
                        : "Direct Messages"
                      : target?.roomId
                        ? target.title
                        : "Community Chat"
                    : active}
                </h1>
                <p className="chat-room-description mt-1 truncate text-[10px] text-muted-foreground lg:text-[11px]">
                  {isChat
                    ? me.kind === "none"
                      ? "Join to start chatting"
                      : connection === "retrying"
                        ? "Reconnecting…"
                        : realtime
                          ? "Live chat"
                          : "Polling updates"
                    : "Yaarzo social space"}
                </p>
              </div>
            </div>
          )}
        </div>
        <div className="chat-room-actions flex items-center gap-0.5">
          {isChat ? (
            <>
              <RoomTools />
              {me.kind === "user" && target?.roomId ? <RoomManager roomId={target.roomId} /> : null}
              <ChatSafety />
            </>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            disabled={!isChat || !target || me.kind === "none"}
            onClick={() => setSearchOpen(!searchOpen)}
            aria-pressed={searchOpen}
            aria-label="Search conversation"
            title="Search messages"
            className="size-8 shrink-0 text-muted-foreground"
          >
            <ChatActionIcon icon={Search} purpose="Search" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={controls.onToggleMembers}
            data-on={controls.membersOpen}
            aria-label="Members"
            title="Members"
            className={`relative ${iconBtn}`}
          >
            <ChatActionIcon icon={Users} purpose="Members" />
            {controls.memberCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-success px-1 text-[8px] font-bold leading-4 text-primary-foreground">
                {controls.memberCount}
              </span>
            ) : null}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={controls.onOpenMyProfile}
            data-on={controls.profileOpen}
            aria-label="My profile"
            title="My profile"
            className={iconBtn}
          >
            <ChatActionIcon icon={CircleUser} purpose="Profile" />
          </Button>
          {isDm && target?.conversationId ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close chat"
              title="Close chat"
              onClick={onCloseDm}
              className="size-7 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
      </header>

      {isDm && target?.conversationId ? (
        <AiDmAssistant conversationId={target.conversationId} />
      ) : null}
      {isChat ? (
        <div className="flex min-h-0 flex-col">
          <div className="chat-room-switcher flex h-10 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border bg-card/70 px-3 scrollbar-none">
            <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-highlight">
              {isDm ? <Send className="size-3.5" /> : <MessageCircle className="size-3.5" />}{" "}
              {isDm ? "Chats" : "Rooms"}
            </span>
            <RoomChips showDms={isDm} onSelectDm={onOpenDm} />
          </div>

        </div>
      ) : null}

      <main
        className={`chat-canvas flex min-h-0 flex-1 overflow-y-auto ${isChat ? "px-2 py-3 sm:px-4" : ""}`}
      >
        {isChat ? (
          searchOpen ? (
            <MessageSearch
              key={searchScope}
              onClose={() => {
                setSearchOpen(false);
              }}
            />
          ) : (
            <ChatFeed showDms={isDm} />
          )
        ) : (
          <CommunityWorkspace
            section={
              Object.entries(sectionLabels).find(([, label]) => label === active)?.[0] ?? "home"
            }
            entryId={entryId}
            composeRequest={composeRequest}
          />
        )}
      </main>

      {isChat ? (
        <footer className="chat-composer-footer premium-panel shrink-0 border-t border-border bg-card/90 p-2.5">
          <p className="chat-composer-label">{themeDefinition.composerLabel}</p>
          <ChatComposer enabled={!openingDm && isChat && (!isDm || !!target?.conversationId)} />
        </footer>
      ) : null}
    </div>
  );
}

export function YaarzoChat({
  initialRecipient,
  initialAccount,
  initialSection,
  entryId,
}: {
  initialRecipient?: string | undefined;
  initialSection?: string | undefined;
  entryId?: string | undefined;
  initialAccount?: "signin" | "signup" | undefined;
} = {}) {
  return (
    <ChatProvider>
      <YaarzoChatScreen
        initialRecipient={initialRecipient}
        initialSection={initialSection}
        entryId={entryId}
        initialAccount={initialAccount}
      />
    </ChatProvider>
  );
}

function YaarzoChatScreen({
  initialRecipient,
  initialAccount,
  initialSection,
  entryId,
}: {
  initialRecipient?: string | undefined;
  initialSection?: string | undefined;
  entryId?: string | undefined;
  initialAccount?: "signin" | "signup" | undefined;
}) {
  const chatTheme = useChatTheme();
  const chat = useChat();
  const { totalUnread } = useChatNotifications();
  const navigate = useNavigate();
  const openDmFn = useServerFn(openChatDm);
  const [openingDm, setOpeningDm] = useState(false);
  const [composeRequest, setComposeRequest] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState(initialSection ?? "Chatrooms");
  const restoringDmContext = useRef(false);
  const { revision } = useChatAuthState();
  const identity = useSocialIdentity();
  const profilePage = useSocialPage("profile");
  const accountId = chat.me.kind === "user" ? chat.me.id : null;
  const accountProfile = accountId ? profilePage.page?.profiles.find((p) => p.id === accountId) : undefined;
  const routeSearch = useSearch({ strict: false });
  const routeCompose = routeSearch["compose"];
  useEffect(() => {
    if (initialSection === "Feed" && routeCompose === "post") setComposeRequest((value) => value + 1);
  }, [initialSection, routeCompose]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const checkAdmin = useServerFn(getBrandingAccess);
  const adminAccess = useQuery({
    queryKey: ["admin", "profile-menu", identity.revision, identity.id],
    queryFn: () => checkAdmin(),
    enabled: accountMenuOpen && !!identity.id && chat.me.kind === "user" && identity.id === chat.me.id,
    retry: false,
    staleTime: 30_000,
  });
  useEffect(() => { setAccountMenuOpen(false); setSettingsOpen(false); }, [revision]);
  const dmFence = useOperationFence(
    `${revision}:${chat.me.kind === "none" ? "none" : chat.me.id}:${active}:${chat.target?.roomId}:${chat.target?.conversationId}`,
  );
  useEffect(() => {
    setOpeningDm(false);
  }, [dmFence]);
  useEffect(() => {
    setActive(initialSection ?? "Chatrooms");
  }, [initialSection]);
  useEffect(() => {
    if (restoringDmContext.current) {
      restoringDmContext.current = false;
      return;
    }
    if (initialSection) return;
    if (chat.target?.conversationId) setActive("Direct Messages");
    else if (chat.target?.roomId) setActive("Chatrooms");
  }, [chat.target, initialSection]);
  const [leftOpen, setLeftOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [navDesktop, setNavDesktop] = useState(true);
  const [membersDesktop, setMembersDesktop] = useState(true);
  const [selectedMember, setSelectedMember] = useState<ChatPresence | null>(null);
  const [profile, setProfile] = useState(!!initialAccount);
  const [profileMode, setProfileMode] = useState<"guest" | "signup">(
    initialAccount === "signup" ? "signup" : "guest",
  );
  useEffect(() => {
    if (chat.me.kind === "user") {
      setProfile(false);
      if (initialAccount) void navigate({ to: "/chatroom", search: {}, replace: true });
    }
  }, [chat.me.kind, initialAccount, navigate]);
  const [isDesktop, setIsDesktop] = useState(true);
  const [wide, setWide] = useState(true);
  const [fourPanelViewport, setFourPanelViewport] = useState(true);
  const layout = useRef<HTMLDivElement>(null);
  const getDmReturnContext = useDmReturnContext({
    active,
    target: chat.target,
    membersOpen: membersOpen || !!selectedMember,
    membersDesktop: membersDesktop || !!selectedMember,
  }, revision);
  const closeDm = () => {
    if (!chat.target?.conversationId) return;
    const previous = getDmReturnContext();
    const returnSection = Object.keys(sectionLabels).find(section => section === routeSearch["returnSection"]);
    if (initialRecipient && returnSection) {
      void navigate({ to: "/social/$section", params: { section: returnSection }, search: {}, replace: true });
      return;
    }
    const lobby = chat.rooms.find((room) => room.isLobby);
    restoringDmContext.current = true;
    chat.setTarget(previous?.target ?? (lobby ? { roomId: lobby.id, conversationId: null, title: lobby.name } : null));
    setActive(previous?.active ?? "Chatrooms");
    setSearchOpen(false);
    setSelectedMember(null);
    setMembersOpen(previous?.membersOpen ?? false);
    setMembersDesktop(previous?.membersDesktop ?? true);
    // Remove a DM-only URL request without returning home or re-opening the recipient.
    if (initialRecipient || initialSection === "Direct Messages") {
      void navigate({ to: "/chatroom", search: {}, replace: true });
    }
  };

  useEffect(() => {
    if (initialSection) return;
    const viewport = window.visualViewport;
    const sync = () => {
      const height = viewport && viewport.scale === 1 ? viewport.height : window.innerHeight;
      layout.current?.style.setProperty("--chat-viewport-height", `${height}px`);
      layout.current?.style.setProperty(
        "--chat-viewport-offset",
        `${viewport?.scale === 1 ? viewport.offsetTop : 0}px`,
      );
    };
    sync();
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [initialSection]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const wideQuery = window.matchMedia("(min-width: 1280px)");
    const fourPanelQuery = window.matchMedia("(min-width: 1440px)");
    const sync = () => {
      setIsDesktop(desktopQuery.matches);
      setWide(wideQuery.matches);
      setFourPanelViewport(fourPanelQuery.matches);
      if (!desktopQuery.matches) {
        setLeftOpen(false);
        setMembersOpen(false);
      }
    };
    sync();
    desktopQuery.addEventListener("change", sync);
    wideQuery.addEventListener("change", sync);
    fourPanelQuery.addEventListener("change", sync);
    return () => {
      desktopQuery.removeEventListener("change", sync);
      wideQuery.removeEventListener("change", sync);
      fourPanelQuery.removeEventListener("change", sync);
    };
  }, []);
  const closeDrawers = () => {
    setLeftOpen(false);
    setMembersOpen(false);
    setProfile(false);
    setSelectedMember(null);
  };

  const selectNavigation = (label: string) => {
    setActive(label);
    if (!isDesktop) setLeftOpen(false);
  };

  const toggleNav = () => {
    if (isDesktop) return setNavDesktop((v) => !v);
    const next = !leftOpen;
    closeDrawers();
    setLeftOpen(next);
  };
  const toggleMembers = () => {
    if (isDesktop) {
      if (selectedMember) {
        setSelectedMember(null);
        setMembersDesktop(true);
        return;
      }
      setMembersDesktop((v) => !v);
      if (!wide) setProfile(false);
      return;
    }
    const next = !membersOpen;
    closeDrawers();
    setMembersOpen(next);
  };
  const openProfile = () => {
    setProfileMode("guest");
    setSelectedMember(null);
    if (!isDesktop) {
      setLeftOpen(false);
      setMembersOpen(false);
    }
    setProfile(true);
  };
  const toggleMyProfile = () => {
    if (profile) return setProfile(false);
    openProfile();
  };

  const selectMember = (member: ChatPresence) => {
    setSelectedMember(member);
    setProfile(false);
    if (!isDesktop) {
      setLeftOpen(false);
      setMembersOpen(false);
    }
  };

  useEffect(() => {
    setSelectedMember(null);
  }, [chat.target?.roomId, chat.target?.conversationId, revision]);
  useEffect(() => {
    if (active !== "Chatrooms") setSelectedMember(null);
  }, [active]);

  // At 1440px the roster and selected member can sit beside the conversation.
  // On narrower desktops the profile takes the roster slot to protect chat width.
  const showNavInline = isDesktop && navDesktop;
  const showMembersInline =
    isDesktop &&
    membersDesktop &&
    (selectedMember ? fourPanelViewport : wide || !profile);
  const showProfileInline = isDesktop && !!profile;
  const showMemberProfileInline = isDesktop && !!selectedMember;
  const drawerOpen = !isDesktop && (leftOpen || membersOpen || !!profile || !!selectedMember);

  useEffect(() => {
    if (!drawerOpen && !(isDesktop && profile)) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (isDesktop) setProfile(false);
        else closeDrawers();
      }
    };
    window.addEventListener("keydown", onKey);
    if (drawerOpen) document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen, isDesktop, profile]);

  const controls: PanelControls = {
    onToggleNav: toggleNav,
    onToggleMembers: toggleMembers,
    onOpenMyProfile: toggleMyProfile,
    navOpen: isDesktop ? navDesktop : leftOpen,
    membersOpen: isDesktop ? showMembersInline : membersOpen,
    profileOpen: profile,
    memberCount: chat.presence.length,
  };

  const openDm = async (userId: string, name: string) => {
    setOpeningDm(true);
    const current = dmFence.capture();
    try {
      const r = await openDmFn({ data: { userId } });
      if (!current()) return;
      if (!r.ok) return chat.setError(r.error);
      chat.setTarget({ roomId: null, conversationId: r.data.conversationId, title: name });
      setActive("Direct Messages");
      if (!isDesktop) closeDrawers();
      await chat.refreshChatData();
    } catch {
      if (current()) chat.setError("Conversation couldn't be opened. Please try again.");
    } finally {
      if (current()) setOpeningDm(false);
    }
  };

  const recipientAttempt = useRef<string | null>(null);
  useEffect(() => {
    if (!initialRecipient || chat.me.kind !== "user" || !chat.target) return;
    const attempt = `${chat.me.id}:${initialRecipient}`;
    if (recipientAttempt.current === attempt) return;
    recipientAttempt.current = attempt;
    if (initialRecipient === chat.me.id) { chat.setError("Choose another member to message."); return; }
    void openDm(initialRecipient, "Direct message");
    // The URL requests a target; the existing server action verifies the actual caller and permissions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRecipient, chat.me, chat.target]);

  // Jump the main section to the DM lobby (used by unread-DM chips in the room bar).
  const openDmLobby = () => {
    selectNavigationWithChat("Direct Messages");
  };

  const selectNavigationWithChat = (label: string) => {
    if (label === "AI Friends & Creativity") {
      void navigate({ to: "/ai-social", search: { tab: "friends" } });
      return;
    }
    selectNavigation(label);
    const socialSection = Object.entries(sectionLabels).find(
      ([, value]) => value === label,
    )?.[0] as SocialSection | undefined;
    if (label === "Direct Messages") void navigate({ to: "/chatroom", search: { view: "messages" } });
    else if (label === "Games" || label === "Mini Games") void navigate({ to: "/games", search: {} });
    else if (socialSection)
      void navigate({ to: "/social/$section", params: { section: socialSection }, search: {} });
    else if (initialSection) void navigate({ to: "/chatroom", search: {} });
    if (label === "Chatrooms" && chat.target?.conversationId) chat.setTarget(null);
  };

  const sidebarProps = {
    active,
    onSelect: selectNavigationWithChat,
    onOpenProfile: openProfile,
    onCreatePost: () => {
      if (active === "Feed") setComposeRequest((value) => value + 1);
      else void navigate({ to: "/social/$section", params: { section: "feed" }, search: { compose: "post" } });
    },
    onSelectMember: selectMember,
  };
  const showChatTheme = (!initialSection && active === "Chatrooms") || active === "My Profile";
  const themeDefinition = getChatTheme(chatTheme.theme);
  const themeVariant = themeDefinition.variant;
  const gatewayStatus = chat.gatewayConnection?.status ?? "idle";
  const gatewayStatusLabel =
    gatewayStatus === "authenticated"
      ? "Authenticated"
      : gatewayStatus === "reconnecting"
        ? "Reconnecting"
        : gatewayStatus === "connecting"
          ? "Connecting"
          : gatewayStatus === "unavailable"
            ? "Unavailable"
            : gatewayStatus === "error"
              ? "Authentication error"
              : "Idle";

  return (
    <div
      ref={layout}
      data-chatroom-experience={!initialSection && active === "Chatrooms" ? "true" : "false"}
      data-chat-theme={showChatTheme ? chatTheme.theme : undefined}
      data-chat-layout={showChatTheme ? themeDefinition.layout : undefined}
      data-chat-nav={showNavInline ? "open" : "closed"}
      data-theme-variant={showChatTheme ? themeVariant : undefined}
      className={`yaarzo-app ${!initialSection ? "chatroom-layout" : ""} flex h-dvh flex-col overflow-hidden bg-background text-foreground transition-colors duration-200`}
    >
      <header
        className={`${active !== "Chatrooms" && active !== "Direct Messages" ? "feed-topbar" : ""} platform-topbar grid h-[52px] shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-sidebar-border px-4 sm:flex sm:justify-between sm:px-6`}
      >
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle navigation"
            title="Toggle navigation"
            className="feed-menu-trigger hidden"
            onClick={toggleNav}
          >
            <PanelLeft />
          </Button>
          <span className="chat-desktop-brand">
            <BrandLogo />
          </span>
          {!initialSection ? (
            <div className="chat-mobile-room min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                {active === "Chatrooms" ? (
                  <ChatThemeIcon
                    theme={chatTheme.theme}
                    className="chat-mobile-theme-identity size-6 rounded-md"
                    iconClassName="size-4"
                  />
                ) : null}
                <h1
                  className="truncate text-xs font-extrabold"
                  title={chat.target?.title ?? "Community Chat"}
                >
                  {chat.target?.title ??
                    (active === "Direct Messages" ? "Direct Messages" : "Community Chat")}
                </h1>
              </div>
              <button
                className="flex items-center gap-1 text-[10px] text-muted-foreground"
                onClick={toggleMembers}
                aria-label="Members"
              >
                <span className="size-1.5 rounded-full bg-success" />
                {chat.me.kind === "none" ? "Join to chat" : `${chat.presence.length} online`}
              </button>
            </div>
          ) : null}
        </div>
        <div className="relative hidden min-w-0 max-w-64 flex-1 2xl:block">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            aria-label="Search Yaarzo"
            disabled
            placeholder="Search users, posts, poetry…"
            className="h-10 bg-card pl-9 text-xs"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {chat.me.kind === "user" ? (
            <div
              role="status"
              aria-label={`Chat WebSocket: ${gatewayStatusLabel}`}
              data-testid="chat-gateway-status"
              className="hidden items-center gap-1.5 rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground lg:flex"
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${gatewayStatus === "authenticated" ? "bg-success" : gatewayStatus === "error" ? "bg-alert" : "bg-muted-foreground"}`}
              />
              Gateway {gatewayStatusLabel}
            </div>
          ) : null}
          {!initialSection ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Room options"
                  className="chat-mobile-options"
                >
                  <MoreHorizontal />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="max-h-[70dvh] w-72 max-w-[calc(100vw-16px)] overflow-y-auto"
                aria-label="Room options"
              >
                <p className="mb-2 text-sm font-bold">
                  {active === "Direct Messages" ? "Chats" : "Rooms"}
                </p>
                <div className="mb-3 flex flex-wrap gap-2">
                  <RoomChips showDms={active === "Direct Messages"} />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <RoomTools />
                  {chat.me.kind === "user" && chat.target?.roomId ? (
                    <RoomManager roomId={chat.target.roomId} />
                  ) : null}
                  <ChatSafety />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Search conversation"
                    disabled={!chat.target || chat.me.kind === "none"}
                    onClick={() => setSearchOpen(!searchOpen)}
                  >
                    <ChatActionIcon icon={Search} purpose="Search" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Members" onClick={toggleMembers}>
                    <ChatActionIcon icon={Users} purpose="Members" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    onClick={() => selectNavigationWithChat("Notifications")}
                  >
                    <ChatActionIcon icon={Bell} purpose="Notifications" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Messages"
                    onClick={() => selectNavigationWithChat("Direct Messages")}
                  >
                    <ChatActionIcon icon={MessageCircle} purpose="Chatrooms" />
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          ) : null}
          <ThemeIcon />
          <ChatThemePicker />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Notifications"
            className="chat-desktop-action relative"
            title="Notifications"
            onClick={() => selectNavigationWithChat("Notifications")}
          >
            <ChatActionIcon icon={Bell} purpose="Notifications" />
            {totalUnread > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-alert px-1 text-[8px] font-bold leading-4 text-alert-foreground shadow-alert">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            ) : null}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Messages"
            className="chat-desktop-action"
            title="Messages"
            onClick={() => selectNavigationWithChat("Direct Messages")}
          >
            <ChatActionIcon icon={MessageCircle} purpose="Chatrooms" />
          </Button>
          <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="gap-1 px-1"
                aria-label="Open account"
                title="Open account"
                disabled={!chat.meLoaded}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary">
                  {chat.me.kind === "none" ? (
                    <ChatActionIcon icon={CircleUser} purpose="Profile" />
                  ) : (
                    chat.me.name.slice(0, 2).toUpperCase()
                  )}
                </span>
                <ChevronDown className="size-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="profile-account-menu w-60 max-w-[calc(100vw-24px)]">
              <div className="flex min-w-0 items-center gap-3 border-b border-border px-3 py-3">
                <ChatAvatar name={chat.me.kind === "none" ? "Your profile" : chat.me.name} avatarUrl={accountProfile?.avatarUrl ?? null} className="size-10" />
                <div className="min-w-0"><p className="truncate text-sm font-bold">{chat.me.kind === "none" ? "Your profile" : chat.me.name}</p><p className="text-xs text-muted-foreground">{accountProfile?.username ? `@${accountProfile.username}` : chat.me.kind === "user" ? "Yaarzo member" : chat.me.kind === "guest" ? "Guest session" : "Not signed in"}</p></div>
              </div>
              {chat.me.kind !== "user" ? <DropdownMenuItem onSelect={() => { openProfile(); setProfileMode("signup"); }}><ChatActionIcon icon={CircleUser} purpose="Profile" />Create account</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => selectNavigationWithChat("My Profile")}>
                <ChatActionIcon icon={PenLine} purpose="Profile" />{chat.me.kind === "user" ? "Edit Profile" : "My Profile"}
              </DropdownMenuItem>
              {chat.me.kind === "user" ? <DropdownMenuItem onSelect={() => setSettingsOpen(true)}><ChatActionIcon icon={Settings} purpose="Settings" />Chat Options</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => selectNavigationWithChat("XP & Activity")}><ChatActionIcon icon={Trophy} purpose="XP & Activity" />Level Info</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => selectNavigationWithChat("Chatrooms")}><ChatActionIcon icon={MessageCircle} purpose="Chatrooms" />Room Options</DropdownMenuItem>
              {identity.id && chat.me.kind === "user" && identity.id === chat.me.id && adminAccess.data?.canPreview === true ? <DropdownMenuItem onSelect={() => void navigate({ to: "/admin", search: {} })}><ChatActionIcon icon={Crown} purpose="Admin" />Admin Panel</DropdownMenuItem> : null}
              {chat.me.kind !== "none" ? <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => void chat.signOut()}>{chat.me.kind === "user" ? "Logout" : "End guest session"}</DropdownMenuItem></> : null}
            </DropdownMenuContent>
          </DropdownMenu>
          {!initialSection && active === "Direct Messages" && chat.target?.conversationId ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close chat"
              title="Close chat"
              onClick={closeDm}
              className="size-7 shrink-0 rounded-md text-muted-foreground hover:text-foreground sm:hidden"
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
      </header>
      {chat.me.kind === "user" ? <ProfileSettings open={settingsOpen} onOpenChange={setSettingsOpen} hideTrigger /> : null}
      <div className="chat-layout-body flex min-h-0 min-w-0 flex-1">
        {showNavInline ? (
          <LeftSidebar {...sidebarProps} />
        ) : null}

        <section className="chat-main-column flex min-h-0 min-w-0 flex-1 flex-col bg-background">
          <EmptyChat
            active={active}
            controls={controls}
            openingDm={openingDm}
            entryId={entryId}
            composeRequest={composeRequest}
            searchOpen={searchOpen}
            setSearchOpen={setSearchOpen}
            onOpenDm={openDmLobby}
            onCloseDm={closeDm}
          />
        </section>

        {showMembersInline && !initialSection ? (
          <MembersPanel
            onClose={() => {
              setMembersDesktop(false);
              if (selectedMember) setSelectedMember(null);
            }}
            onOpenDm={openDm}
            onSelectMember={active === "Chatrooms" ? selectMember : undefined}
            selectedMemberKey={selectedMember?.key}
          />
        ) : null}
        {showProfileInline && profile ? (
          <ProfilePanel onClose={() => setProfile(false)} initialMode={profileMode} />
        ) : null}
        {showMemberProfileInline && selectedMember ? (
          <MemberProfilePanel
            member={selectedMember}
            onClose={() => setSelectedMember(null)}
            onMessage={() => {
              if (selectedMember.userId) void openDm(selectedMember.userId, selectedMember.name);
            }}
            canMessage={
              chat.me.kind === "user" &&
              !selectedMember.isGuest &&
              !!selectedMember.userId &&
              selectedMember.userId !== chat.me.id
            }
          />
        ) : null}
        {fourPanelViewport &&
        active === "Chatrooms" &&
        !initialSection &&
        !selectedMember &&
        !profile &&
        membersDesktop &&
        !chat.target?.conversationId ? (
          <InsightPanel />
        ) : null}
      </div>

      {drawerOpen ? (
        <div className={`fixed inset-0 z-50 flex ${leftOpen ? "justify-start" : "justify-end"}`}>
          <div
            className="drawer-backdrop absolute inset-0 bg-overlay"
            onClick={closeDrawers}
            aria-hidden="true"
          />
          <div
            className={`relative h-full max-w-[88vw] shadow-2xl ${leftOpen ? "drawer-left" : "drawer-right"}`}
            role="dialog"
            aria-modal="true"
          >
            {leftOpen ? (
              <LeftSidebar {...sidebarProps} mobile onClose={closeDrawers} />
            ) : membersOpen ? (
              <MembersPanel
                onClose={closeDrawers}
                onOpenDm={openDm}
                onSelectMember={active === "Chatrooms" ? selectMember : undefined}
                selectedMemberKey={selectedMember?.key}
              />
            ) : selectedMember ? (
              <MemberProfilePanel
                member={selectedMember}
                onClose={closeDrawers}
                onMessage={() => {
                  if (selectedMember.userId) void openDm(selectedMember.userId, selectedMember.name);
                }}
                canMessage={
                  chat.me.kind === "user" &&
                  !selectedMember.isGuest &&
                  !!selectedMember.userId &&
                  selectedMember.userId !== chat.me.id
                }
              />
            ) : profile ? (
              <ProfilePanel onClose={closeDrawers} initialMode={profileMode} />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
