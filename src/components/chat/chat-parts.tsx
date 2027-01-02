import { AiMemberAvatar } from "@/components/ai-chatroom/avatar";
import { disclosedAiName } from "@/lib/ai-chatroom/contracts";
import { sendEmailSignIn } from "@/lib/auth/account-actions";
import { RegistrationForm } from "./registration-form";
import { signInUsername } from "@/lib/auth/identity.functions";
import { BrandLogo } from "@/components/branding/brand-logo";
import { MemberXp, useMemberXp } from "@/components/social/member-xp";
import { XpSummary } from "@/components/social/xp-summary";
import { SocialLoginButtons } from "./social-login-buttons";
import { ChatActionIcon } from "./chat-action-icon";
import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CheckCheck,
  LogOut,
  MessageCircle,
  Paperclip,
  Reply as ReplyIcon,
  RotateCw,
  Send,
  Users,
  X,
} from "lucide-react";
import { levelFromXp, tierForLevel } from "@/lib/social/competitions";
import { THEME_MOCK, mockXpFor, resolveXp } from "@/lib/chat/theme-mock";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sendPasswordReset, signInWithIdentifier } from "@/lib/auth/account-actions";
import type { UiMessage, YaarzoChatState } from "@/hooks/use-yaarzo-chat";
import type { ChatPresence } from "@/lib/chat/chat.functions";
import { useChat } from "./chat-context";
import { MessageActions, ProfileSettings } from "./chat-tools";
import { MessageAttachment } from "./message-attachment";
import { useAttachmentQueue } from "@/hooks/use-attachment-queue";
import { EmojiPicker } from "./emoji-picker";
import { insertComposerEmoji } from "@/lib/chat/composer-emoji";
import { DraftImages } from "./draft-images";
import { useChatAuthState } from "./auth-state";
import {
  nextScrollPosition,
  resizedScrollPosition,
  type ScrollSnapshot,
} from "@/lib/chat/scroll-anchor";
import { useServerFn } from "@tanstack/react-start";
import {
  listOfflineChatMembers,
  discardChatAttachment,
  getChatAttachmentAvailability,
  uploadChatAttachment,
} from "@/lib/chat/chat.functions";
import { ATTACHMENT_MAX_COUNT } from "@/lib/chat/attachments";

const initials = (name: string) => name.trim().slice(0, 2).toUpperCase() || "YZ";

function Avatar({ name, guest }: { name: string; guest?: boolean }) {
  return (
    <div
      className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold ${guest ? "border-border bg-secondary text-muted-foreground" : "border-primary/50 bg-primary/15 text-primary"}`}
    >
      {initials(name)}
    </div>
  );
}

export function ChatAvatar({
  name,
  guest,
  avatarUrl,
  className = "size-8",
}: {
  name: string;
  guest?: boolean;
  avatarUrl?: string | null;
  className?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div
      className={`chat-avatar relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border text-[10px] font-extrabold ${className} ${guest ? "border-border bg-secondary text-muted-foreground" : "border-primary/50 bg-primary/15 text-primary"}`}
      aria-label={name}
    >
      {disclosedAiName(name) ? <AiMemberAvatar name={name.replace(/ · AI$/u, "")} /> : avatarUrl && !imageFailed ? (
        <img
          src={avatarUrl}
          alt=""
          className="absolute inset-0 size-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        initials(name)
      )}
    </div>
  );
}

/* ---------- Sidebar account card ---------- */
export function ChatAccountCard({ onOpenProfile }: { onOpenProfile?: (() => void) | undefined }) {
  const { me, signOut } = useChat();
  const label = me.kind === "none" ? "Guest" : me.name;
  const sub =
    me.kind === "user" ? "Signed in" : me.kind === "guest" ? "Guest session" : "Not signed in";
  return (
    <div className="flex items-center gap-2 rounded-md border border-sidebar-border bg-background/35 px-2 py-1.5">
      <Button
        variant="ghost"
        type="button"
        onClick={onOpenProfile}
        className="h-auto min-w-0 flex-1 justify-start gap-2 p-0 text-left"
        aria-label="Open my profile"
      >
        {me.kind === "none" ? (
          <div className="flex size-8 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
            <ChatActionIcon icon={Users} purpose="Users" className="size-4" />
          </div>
        ) : (
          <Avatar name={label} guest={me.kind === "guest"} />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-foreground">{label}</p>
          <p className="truncate text-[8px] text-muted-foreground">{sub}</p>
          {me.kind === "user" ? <MemberXp userId={me.id} compact /> : null}
        </div>
      </Button>
      {me.kind !== "none" ? (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void signOut()}
          aria-label={me.kind === "user" ? "Logout" : "End guest session"}
          title={me.kind === "user" ? "Logout" : "End guest session"}
          className="size-8 text-muted-foreground"
        >
          <LogOut />
        </Button>
      ) : null}
    </div>
  );
}

/* ---------- Profile panel body: sign in, sign up, guest ---------- */
export function ProfileAccount({
  initialMode = "guest",
  publicAccount = false,
}: { initialMode?: "guest" | "signin" | "signup" | undefined; publicAccount?: boolean } = {}) {
  const usernameLogin = useServerFn(signInUsername);
  const { me, meLoaded, joinAsGuest, signOut } = useChat();
  const [mode, setMode] = useState<"guest" | "signin" | "signup" | "forgot">(initialMode);
  const [nickname, setNickname] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("other");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (meLoaded === false)
    return (
      <p role="status" className="text-xs text-muted-foreground">
        Checking account…
      </p>
    );

  if (me.kind === "user" || (me.kind === "guest" && mode !== "signup" && !publicAccount)) {
    return (
      <>
        <h2 className="max-w-full truncate text-sm font-extrabold text-foreground">{me.name}</h2>
        <p className="mt-1 text-[9px] text-muted-foreground">
          {me.kind === "user" ? "Signed in" : "Guest session · public rooms only"}
        </p>
        <ProfileSettings />
        <Button
          onClick={() => void signOut()}
          className="accent-button mt-4 h-8 w-full text-[10px]"
        >
          {me.kind === "user" ? "Logout" : "End guest session"}
        </Button>
      </>
    );
  }

  if (mode === "signup") return <div className="space-y-3">
    <h2 className="text-center text-sm font-extrabold">Create your account</h2>
    <RegistrationForm />
    <Button type="button" variant="link" onClick={() => { setMode("signin"); setNote(null); }}>Back to Login</Button>
  </div>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      if (mode === "guest") {
        const err = await joinAsGuest(nickname, gender);
        if (err) setNote(err);
      } else if (mode === "forgot") {
        setNote(await sendPasswordReset(email));
      } else if (mode === "signin") {
        const err = await signInWithIdentifier(email, password, usernameLogin);
        if (err) setNote(err);
      }
    } catch {
      setNote("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const field = "h-8 bg-background/55 text-[11px]";
  return (
    <form onSubmit={submit} className="w-full text-left">
      <div className="mb-4 flex justify-center">
        <BrandLogo />
      </div>
      <h2 className="text-center text-sm font-extrabold text-foreground">Join Yaarzo</h2>
      {publicAccount ? (
        <div className="mt-3 grid grid-cols-2 gap-1">
          {(["signin", "signup"] as const).map((m) => (
            <Button
              key={m}
              type="button"
              variant="ghost"
              onClick={() => {
                setMode(m);
                setNote(null);
              }}
              data-on={mode === m}
              className="h-7 rounded-md border border-border px-1 text-[9px] font-bold text-muted-foreground data-[on=true]:bg-secondary data-[on=true]:text-primary"
            >
              {m === "signin" ? "Sign in" : "Sign up"}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="mt-3 space-y-2">
        {mode === "guest" ? (
          <>
            <Input
              aria-label="Nickname"
              placeholder="Nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className={field}
              required
              minLength={2}
              maxLength={24}
            />
            <Select value={gender} onValueChange={(v) => setGender(v as typeof gender)}>
              <SelectTrigger aria-label="Gender" className={`${field} w-full`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="male">Male</SelectItem>
                <SelectItem value="female">Female</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </>
        ) : (
          <>
            <Input
              aria-label={mode === "forgot" ? "Email" : "Email or Username"}
              type={mode === "forgot" ? "email" : "text"}
              autoComplete={mode === "forgot" ? "email" : "username"}
              maxLength={254}
              placeholder={mode === "forgot" ? "Email" : "Email or Username"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
              required
            />
            {mode !== "forgot" ? (
              <Input
                aria-label="Password"
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={field}
                required
                minLength={6}
              />
            ) : null}
          </>
        )}
      </div>
      {note ? (
        <p role="status" className="mt-2 text-[10px] leading-4 text-alert">
          {note}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="accent-button mt-3 h-8 w-full text-[10px]">
        {mode === "guest"
          ? "Join as guest"
          : mode === "signin"
            ? "Sign in"
            : mode === "forgot"
              ? "Send reset link"
              : "Create account"}
      </Button>
      {mode === "signin" ? <><Button type="button" variant="outline" disabled={busy} className="mt-2 w-full text-xs" onClick={async () => { setBusy(true); try { setNote(await sendEmailSignIn(email)); } catch { setNote("The sign-in email could not be sent. Please retry."); } finally { setBusy(false); } }}>Email me a sign-in link</Button><SocialLoginButtons /></> : null}
      {mode === "signin" ? (
        <Button
          type="button"
          variant="link"
          onClick={() => {
            setMode("forgot");
            setNote(null);
          }}
          className="mt-1 w-full text-[10px]"
        >
          Forgot password?
        </Button>
      ) : null}
    </form>
  );
}

/* ---------- Members panel body ---------- */
export function MembersList({
  onOpenDm,
  onSelectMember,
  selectedMemberKey,
}: {
  onOpenDm: (userId: string, name: string) => void;
  onSelectMember?: ((member: ChatPresence) => void) | undefined;
  selectedMemberKey?: string | null | undefined;
}) {
  const { presence, me, target } = useChat();
  const [q, setQ] = useState("");
  const fetchOffline = useServerFn(listOfflineChatMembers);
  const [offline, setOffline] = useState<ChatPresence[]>([]);
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [offlineLoading, setOfflineLoading] = useState(false);
  const [offlineOffset, setOfflineOffset] = useState(0);
  const [moreOffline, setMoreOffline] = useState(false);
  const scope = `${me.kind}:${me.kind === "none" ? "" : me.id}:${target?.roomId ?? ""}:${q}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const onlineIds = new Set(presence.flatMap((member) => member.userId ? [member.userId] : []));
  const onlineSignature = [...onlineIds].sort().join(",");
  useEffect(() => {
    let cancelled = false;
    setOffline([]); setOfflineOffset(0); setMoreOffline(false); setOfflineError(null);
    if (me.kind === "none" || !target?.roomId) return;
    setOfflineLoading(true);
    const timer = setTimeout(() => {
      void fetchOffline({ data: { roomId: target.roomId!, search: q.slice(0,100), offset: 0 } })
        .then((result) => {
          if (cancelled) return;
          if (result.ok) { setOffline(result.data); setOfflineOffset(result.data.length); setMoreOffline(result.data.length === 25); }
          else setOfflineError(result.error);
        }).catch(() => { if (!cancelled) setOfflineError("Offline members could not be loaded. Please retry."); })
        .finally(() => { if (!cancelled) setOfflineLoading(false); });
    }, q ? 200 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [scope, onlineSignature, fetchOffline]);
  const loadOffline = async () => {
    if (offlineLoading || !target?.roomId) return;
    const requestScope = scope;
    setOfflineLoading(true); setOfflineError(null);
    try {
      const result = await fetchOffline({ data: { roomId: target.roomId, search: q.slice(0,100), offset: offlineOffset } });
      if (currentScope.current !== requestScope) return;
      if (result.ok) {
        setOffline((rows) => [...new Map([...rows,...result.data].map((row) => [row.key,row])).values()]);
        setOfflineOffset(offlineOffset + result.data.length); setMoreOffline(result.data.length === 25);
      } else setOfflineError(result.error);
    } catch { if (currentScope.current === requestScope) setOfflineError("Offline members could not be loaded. Please retry."); }
    finally { if (currentScope.current === requestScope) setOfflineLoading(false); }
  };
  const offlineRows = offline.filter((member) => member.userId && !onlineIds.has(member.userId) && (me.kind !== "user" || member.userId !== me.id));
  const list = presence.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  const xpQuery = useMemberXp(
    me.kind === "user" ? presence.flatMap((p) => (!p.isGuest && p.userId ? [p.userId] : [])) : [],
  );
  if (me.kind === "none" || !target?.roomId) {
    return (
      <div className="chat-members-empty flex flex-1 flex-col items-center justify-center px-7 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground">
          <ChatActionIcon icon={Users} purpose="Users" className="size-6" />
        </div>
        <h3 className="text-sm font-bold text-foreground">
          {me.kind === "none" ? "Join to see who's here" : "Members show in rooms"}
        </h3>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {me.kind === "none"
            ? "Join as a guest from your profile."
            : "Open a chatroom to see who's online."}
        </p>
      </div>
    );
  }

  // Tier grouping derived from real XP: Guardians (lv 50+), VIPs (lv 25+),
  // everyone else Online. Levels load async, so members fall through to
  // "Online" until their XP arrives, then move up when it does.
  type Enriched = ChatPresence & { xp: number | null; level: number; tier: "guardian" | "vip" | "online" };
  const enriched: Enriched[] = list.map((p) => {
    const realXp = p.userId && !p.isGuest ? xpQuery.data?.[p.userId] ?? null : null;
    const xp =
      realXp ?? (THEME_MOCK && !p.isGuest ? mockXpFor(p.name) : null);
    const level = xp == null ? 0 : levelFromXp(xp).level;
    const tier = tierForLevel(level);
    return { ...p, xp, level, tier };
  });
  const tierOrder: Array<Enriched["tier"]> = ["guardian", "vip", "online"];
  const tierSections = tierOrder.map((tier) => {
    const rows = enriched
      .filter((p) => p.tier === tier)
      .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    return {
      key: tier,
      tier,
      rows,
      label: tier === "guardian" ? "Guardians" : tier === "vip" ? "VIP" : "Online",
      icon: tier === "guardian" ? "👑" : tier === "vip" ? "⭐" : "●",
      tone:
        tier === "guardian"
          ? "text-amber"
          : tier === "vip"
            ? "text-highlight"
            : "text-success",
    };
  });

  const renderRow = (p: Enriched) => {
    const canDm = me.kind === "user" && !p.isGuest && !disclosedAiName(p.name) && p.userId && p.userId !== me.id;
    const levelBadge =
      p.level > 0 ? (
        <span className="chat-member-level ml-1.5 shrink-0 rounded-full px-1.5 py-px text-[8px] font-extrabold">
          Lv {p.level}
        </span>
      ) : null;
    const showXp = me.kind === "user" && !p.isGuest && p.userId;
    return (
      <div
        key={p.key}
        className={
          onSelectMember
            ? `chat-member-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-md px-1 py-1.5 ${selectedMemberKey === p.key ? "is-selected" : ""}`
            : "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-1.5 hover:bg-secondary/50"
        }
      >
        {onSelectMember ? (
          <button
            type="button"
            className="chat-member-select grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-1 text-left"
            aria-pressed={selectedMemberKey === p.key}
            onClick={() => onSelectMember?.(p)}
          >
            <ChatAvatar name={p.name} guest={p.isGuest} avatarUrl={p.avatarUrl} />
            <span className="min-w-0">
              <span className="chat-member-name block truncate text-[11px] font-bold text-foreground">
                {p.name}
              </span>
              <span className="chat-member-meta block truncate text-[8px] text-muted-foreground">
                {disclosedAiName(p.name) ? "AI-operated member" : p.isGuest ? "Guest" : "Member"} · {p.status}
              </span>
            </span>
            {levelBadge}
          </button>
        ) : (
          <>
            <ChatAvatar name={p.name} guest={p.isGuest} avatarUrl={p.avatarUrl} />
            <div className="min-w-0">
              <p className="flex min-w-0 items-center gap-1">
                <span className="truncate text-[11px] font-bold text-foreground">{p.name}</span>
                {levelBadge}
              </p>
              <p className="truncate text-[8px] text-muted-foreground">
                {disclosedAiName(p.name) ? "AI-operated member" : p.isGuest ? "Guest" : "Member"} · {p.status}
              </p>
              {showXp ? <XpSummary xp={p.xp} compact /> : null}
            </div>
          </>
        )}
        {canDm ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (p.userId) onOpenDm(p.userId, p.name);
            }}
            aria-label={`Message ${p.name}`}
            title={`Message ${p.name}`}
            className="size-7 text-muted-foreground"
          >
            <MessageCircle />
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <div className="chat-members-search border-b border-border p-2.5">
        <Input
          aria-label="Search room members"
          placeholder="Search members…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-8 bg-background/45 text-[9px]"
        />
      </div>
      <div
        className="chat-members-list min-h-0 flex-1 overflow-y-auto p-2"
        aria-label="Online members"
      >
        <h3 className="px-1 py-2 text-[10px] font-extrabold tracking-wider text-success">ONLINE ({enriched.length})</h3>
        {enriched.length ? (
          <>
            {tierSections.map((tier) =>
              tier.rows.length ? (
                <div key={tier.key} className="mb-2">
                  <p
                    className={`chat-members-tier mb-1 flex items-center gap-1 px-1 text-[8px] font-extrabold uppercase tracking-wide ${tier.tone}`}
                  >
                    <span aria-hidden="true">{tier.icon || "●"}</span>
                    {tier.label} ({tier.rows.length})
                  </p>
                  {tier.rows.map(renderRow)}
                </div>
              ) : null,
            )}
          </>
        ) : (
          <p className="px-1 py-2 text-[10px] text-muted-foreground">
            No online members match {q ? `“${q}”` : "the search"}.
          </p>
        )}
        <section aria-label="Offline members" className="mt-3 border-t border-border pt-2">
          <h3 className="px-1 py-2 text-[10px] font-extrabold tracking-wider text-muted-foreground">OFFLINE ({offlineRows.length})</h3>
          {offlineRows.map((member) => renderRow({ ...member, xp: null, level: 0, tier: "online" }))}
          {offlineLoading ? <p role="status" className="px-1 text-[10px] text-muted-foreground">Loading offline members…</p> : null}
          {offlineError ? <p role="alert" className="px-1 text-[10px] text-alert">{offlineError}</p> : null}
          {!offlineLoading && !offlineError && !offlineRows.length ? <p className="px-1 text-[10px] text-muted-foreground">No eligible offline members{q ? " match the search" : " available"}.</p> : null}
          {moreOffline || offlineError ? <Button variant="ghost" size="sm" disabled={offlineLoading} onClick={() => void loadOffline()} className="mt-2 w-full text-xs">{offlineError ? "Retry offline members" : "Load more offline members"}</Button> : null}
        </section>
      </div>
    </>
  );
}

/* ---------- Room & DM switcher (lives in the chip bar) ---------- */
export function RoomChips({ showDms, onSelectDm }: { showDms: boolean; onSelectDm?: (() => void) | undefined }) {
  const { rooms, conversations, target, setTarget, me } = useChat();
  const chip =
    "topic-chip h-6 shrink-0 rounded-full border-border bg-secondary/55 px-2.5 text-[9px] text-muted-foreground hover:text-foreground data-[on=true]:border-primary/60 data-[on=true]:text-primary";
  if (showDms) {
    if (me.kind !== "user")
      return (
        <span className="text-[10px] text-muted-foreground">
          A registered account is required for direct messages.
        </span>
      );
    if (!conversations.length)
      return (
        <span className="text-[10px] text-muted-foreground">
          No conversations yet — tap the message icon next to a member.
        </span>
      );
    // Lobby order: most recent conversation first; counts shown live.
    const lobby = [...conversations].sort((a, b) =>
      (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
    );
    return (
      <>
        {lobby.map((c) => (
          <Button
            key={c.id}
            variant="outline"
            size="sm"
            data-on={target?.conversationId === c.id}
            onClick={() => setTarget({ roomId: null, conversationId: c.id, title: c.otherName })}
            className={`${chip} relative`}
          >
            {c.otherName}
            {c.unread > 0 ? (
              <span
                className="chat-unread-badge absolute -right-2 top-1/2 flex h-4 min-w-4 -translate-y-1/2 items-center justify-center rounded-full bg-alert px-1 text-[9px] font-bold leading-4 text-white shadow"
                aria-hidden="true"
              >
                {c.unread > 99 ? "99+" : c.unread}
              </span>
            ) : null}
          </Button>
        ))}
      </>
    );
  }
  const unreadDms =
    me.kind === "user"
      ? conversations
          .filter((c) => c.unread > 0)
          .sort((a, b) => (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""))
      : [];
  return (
    <>
      {rooms.map((r) => (
        <Button
          key={r.id}
          variant="outline"
          size="sm"
          data-on={target?.roomId === r.id}
          onClick={() => setTarget({ roomId: r.id, conversationId: null, title: r.name })}
          className={chip}
        >
          {r.name}
        </Button>
      ))}
      {/* DM lobby: conversations with unread messages surface here in real time. */}
      {unreadDms.length ? (
        <>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-border" aria-hidden="true" />
          {unreadDms.map((c) => (
            <Button
              key={c.id}
              variant="outline"
              size="sm"
              data-on={false}
              onClick={() => {
                setTarget({ roomId: null, conversationId: c.id, title: c.otherName });
                onSelectDm?.();
              }}
              className={`${chip} relative border-alert/50 bg-alert/10 text-foreground`}
              aria-label={`Open chat with ${c.otherName} (${c.unread} unread)`}
            >
              {c.otherName}
              <span
                className="chat-unread-badge absolute -right-2 top-1/2 flex h-4 min-w-4 -translate-y-1/2 items-center justify-center rounded-full bg-alert px-1 text-[9px] font-bold leading-4 text-white shadow"
                aria-hidden="true"
              >
                {c.unread > 99 ? "99+" : c.unread}
              </span>
            </Button>
          ))}
        </>
      ) : null}
    </>
  );
}

/* ---------- Message feed ---------- */
/** Compact "Lv N" + tier label shown next to a sender's name when XP is known. */
function SenderLevelChip({ xp, isOwn }: { xp: number | null | undefined; isOwn: boolean }) {
  if (xp == null || xp < 0) return null;
  const { level } = levelFromXp(xp);
  const tier = tierForLevel(level);
  if (level < 2 && !isOwn) return null;
  return (
    <span className="chat-level-chip inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[8px] font-extrabold">
      <span>{tier === "guardian" ? "👑" : tier === "vip" ? "⭐" : ""}</span>
      Lv {level}
      {tier === "guardian" ? <span className="chat-level-tier">Guardian</span> : null}
      {tier === "vip" ? <span className="chat-level-tier">VIP</span> : null}
    </span>
  );
}

const QUICK_REACTIONS = ["❤️", "🔥", "💔", "😂"] as const;

const MessageRow = memo(function MessageRow({
  m,
  quoted,
  read,
  isOwn,
  isUser,
  showDms,
  senderXp,
  setReply,
  sendMessage,
  toggleReaction,
}: {
  m: UiMessage;
  quoted: UiMessage | undefined;
  read: boolean;
  isOwn: boolean;
  isUser: boolean;
  showDms: boolean;
  senderXp: number | null | undefined;
  setReply: YaarzoChatState["setReply"];
  sendMessage: YaarzoChatState["sendMessage"];
  toggleReaction: YaarzoChatState["toggleReaction"];
}) {
  return (
    <div
      data-chat-message-own={isOwn ? "true" : "false"}
      className={`yaarzo-message-row ${showDms ? "group grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 rounded-lg px-2 py-1.5" : "chatroom-message-row group grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 rounded-lg px-2 py-2"} ${m.state === "failed" ? "bg-alert/10" : ""}`}
    >
      {showDms ? (
        <Avatar name={m.senderName} guest={!!m.senderGuestId} />
      ) : (
        <ChatAvatar
          name={m.senderName}
          guest={!!m.senderGuestId}
          avatarUrl={m.senderAvatarUrl}
          className="size-9"
        />
      )}
      <div className="chat-message-copy min-w-0">
        <div className="chat-message-meta flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="chat-message-sender truncate text-[11px] font-extrabold text-foreground">
            {m.senderName}
          </span>
          {disclosedAiName(m.senderName) ? <span aria-label="AI-operated account, not a real person" className="text-[9px] font-bold text-primary">AI-operated</span> : null}
          <SenderLevelChip xp={senderXp} isOwn={isOwn} />
          {m.senderGuestId ? (
            <span className="text-[8px] font-bold uppercase text-muted-foreground">Guest</span>
          ) : null}
          <time className="shrink-0 text-[9px] text-muted-foreground" dateTime={m.createdAt}>
            {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </time>
        </div>
        {m.replyToId ? (
          <blockquote className="my-1 truncate border-l-2 border-primary/60 pl-2 text-[10px] text-muted-foreground">
            {quoted
              ? `${quoted.senderName}: ${quoted.deletedAt ? "Message removed" : quoted.body}`
              : "Earlier message"}
          </blockquote>
        ) : null}
        <p
          className={`chat-message-body whitespace-pre-wrap [overflow-wrap:anywhere] text-[12px] leading-5 ${m.deletedAt ? "italic text-muted-foreground" : "text-foreground"}`}
        >
          {m.deletedAt ? "Message removed" : m.body}
        </p>
        {m.editedAt && !m.deletedAt ? (
          <p className="text-[9px] text-muted-foreground">Edited</p>
        ) : null}
        {!m.deletedAt && !m.state
          ? (m.attachments ?? []).map((file) => (
              <MessageAttachment key={file.id} attachment={file} />
            ))
          : null}
        {read && !m.state ? (
          <span className="inline-flex items-center gap-1 text-[9px] text-cyan">
            <CheckCheck className="size-3" /> Read
          </span>
        ) : null}
        {m.state === "pending" ? (
          <p className="text-[9px] text-muted-foreground">Sending…</p>
        ) : null}
        {m.state === "failed" ? (
          <Button
            variant="ghost"
            type="button"
            onClick={() => void sendMessage(m.body ?? "", m)}
            className="mt-0.5 h-auto gap-1 p-0 text-[9px] font-bold text-alert"
          >
            <RotateCw className="size-3" /> Not sent — retry
          </Button>
        ) : null}
        {!m.deletedAt && !m.state ? (
          <div className="chat-message-quick-actions mt-1 flex flex-wrap items-center gap-1">
            {/* Only reactions that were actually given show up, with their real counts. */}
            {m.reactions.map((r) => (
              <Button
                variant="outline"
                key={r.emoji}
                type="button"
                disabled={!isUser}
                onClick={() => void toggleReaction(m.id, r.emoji)}
                data-chat-reaction-active={r.mine ? "true" : "false"}
                aria-pressed={r.mine}
                aria-label={`React ${r.emoji}`}
                className="chat-quick-reaction h-5 rounded-full border px-1.5 text-[10px] font-bold"
              >
                {r.emoji} <span className="ml-0.5">{r.count}</span>
              </Button>
            ))}
            {/* Quick reactions not given yet stay hidden until the row is hovered. */}
            <div className="chat-reaction-revealer flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
              {QUICK_REACTIONS.filter((emoji) => !m.reactions.some((r) => r.emoji === emoji)).map(
                (emoji) => (
                  <Button
                    variant="outline"
                    key={emoji}
                    type="button"
                    disabled={!isUser}
                    onClick={() => void toggleReaction(m.id, emoji)}
                    aria-label={`React ${emoji}`}
                    className="chat-quick-reaction h-5 rounded-full border px-1.5 text-[10px] font-bold"
                  >
                    {emoji}
                  </Button>
                ),
              )}
            </div>
            <Button
              variant="outline"
              type="button"
              onClick={() => setReply(m)}
              className="chat-quick-reply h-5 rounded-full border px-2 text-[10px] font-bold text-muted-foreground hover:text-foreground"
            >
              <ReplyIcon className="mr-0.5 size-3" /> Reply
            </Button>
          </div>
        ) : null}
      </div>
      <MessageActions message={m} />
    </div>
  );
});

export function ChatFeed({ showDms = false }: { showDms?: boolean }) {
  const {
    messages,
    me,
    meLoaded,
    target,
    hasOlder,
    loadingOlder,
    loadOlder,
    receipts,
    deliveryStates = {},
    sendMessage,
    toggleReaction,
    setReply,
  } = useChat();
  const byId = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const senderXp = useMemberXp(
    me.kind === "user"
      ? [...new Set(messages.map((m) => m.senderUserId).filter((id): id is string => !!id))]
      : [],
  );
  const readSeq = receipts
    .filter((pointer) => me.kind !== "user" || pointer.user_id !== me.id)
    .reduce((max, pointer) => Math.max(max, pointer.last_read_seq), 0);
  const end = useRef<HTMLDivElement>(null);
  const scroll = useRef<ScrollSnapshot>({
    firstId: null,
    lastId: null,
    height: 0,
    top: 0,
    nearBottom: true,
  });
  useEffect(() => {
    const main = end.current?.closest("main");
    if (!main) {
      end.current?.scrollIntoView({ block: "end" });
      return;
    }
    const last = messages.at(-1);
    const position = nextScrollPosition(scroll.current, {
      firstId: messages[0]?.id ?? null,
      lastId: last?.id ?? null,
      height: main.scrollHeight,
      ownPending:
        last?.state === "pending" && last.senderUserId === (me.kind === "user" ? me.id : null),
    });
    if (position !== null) main.scrollTop = position;
    const update = () => {
      scroll.current = {
        firstId: messages[0]?.id ?? null,
        lastId: last?.id ?? null,
        height: main.scrollHeight,
        top: main.scrollTop,
        nearBottom: main.scrollHeight - main.scrollTop - main.clientHeight < 80,
      };
    };
    update();
    main.addEventListener("scroll", update);
    const resize = new ResizeObserver(() => {
      main.scrollTop = resizedScrollPosition(scroll.current, main.scrollHeight);
      update();
    });
    resize.observe(main);
    return () => {
      main.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [messages, me]);

  if (showDms && !target?.conversationId)
    return <p className="m-auto text-sm text-muted-foreground">Choose a conversation.</p>;
  if (meLoaded && me.kind === "none") {
    return (
      <div className="chatroom-guest-state empty-state m-auto max-w-md text-center">
        <div className="chatroom-guest-mark mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl border border-primary/45 bg-primary/10 text-primary shadow-brand">
          <ChatActionIcon icon={MessageCircle} purpose="MessageCircle" className="size-6" />
        </div>
        <h2 className="text-base font-extrabold text-foreground">Join the conversation</h2>
        <p className="mx-auto mt-2 max-w-sm text-[11px] leading-5 text-muted-foreground">
          Join as a guest from your profile to read and send messages.
        </p>
      </div>
    );
  }
  if (!messages.length) {
    return (
      <div className="chatroom-empty-state empty-state m-auto max-w-xs text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-xl border border-primary/45 bg-primary/10 text-primary shadow-brand">
          <ChatActionIcon icon={MessageCircle} purpose="MessageCircle" className="size-6" />
        </div>
        <h2 className="text-base font-extrabold text-foreground">
          {target ? `No messages in ${target.title} yet` : "Loading rooms…"}
        </h2>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
          Say hello to start the conversation.
        </p>
      </div>
    );
  }
  return (
    <div className="chat-message-list w-full min-w-0 space-y-0.5" aria-label="Messages" role="log">
      {hasOlder ? (
        <Button
          variant="ghost"
          className="mx-auto flex h-8 text-xs"
          disabled={loadingOlder}
          onClick={() => void loadOlder()}
        >
          Load earlier messages
        </Button>
      ) : null}
      {messages.map((m) => m.kind === "system" ? (
        <div key={m.id} className="chat-system-event flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-center text-[10px] text-muted-foreground" data-chat-system-event="true">
          <span>{m.deletedAt ? "System event removed" : m.body}</span>
          <time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
        </div>
      ) : (
        <MessageRow
          key={m.id}
          m={m}
          quoted={m.replyToId ? byId.get(m.replyToId) : undefined}
          read={
            m.seq <= readSeq &&
            ((me.kind === "user" && m.senderUserId === me.id) ||
              (me.kind === "guest" && m.senderGuestId === me.id))
          }
          isOwn={
            (me.kind === "user" && m.senderUserId === me.id) ||
            (me.kind === "guest" && m.senderGuestId === me.id)
          }
          isUser={me.kind === "user"}
          showDms={showDms}
          senderXp={
            m.senderUserId
              ? resolveXp(senderXp.data?.[m.senderUserId], m.senderName)
              : m.senderGuestId
                ? 0
                : undefined
          }
          setReply={setReply}
          sendMessage={sendMessage}
          toggleReaction={toggleReaction}
        />
      ))}
      <div ref={end} />
    </div>
  );
}

/* ---------- Composer ---------- */
export function ChatComposer({ enabled = true }: { enabled?: boolean }) {
  const { me, target, sendMessage, error, notifyTyping, typing, reply, setReply, canSend } =
    useChat();
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const textRef = useRef("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiError, setEmojiError] = useState<string | null>(null);
  const [available, setAvailable] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { revision } = useChatAuthState();
  const checkStorage = useServerFn(getChatAttachmentAvailability);
  const upload = useServerFn(uploadChatAttachment);
  const discard = useServerFn(discardChatAttachment);
  const targetKey = `${revision}:${me.kind === "none" ? "none" : me.id}:${target?.roomId ?? target?.conversationId ?? "none"}`;
  const currentTarget = useRef(targetKey);
  currentTarget.current = targetKey;
  const queue = useAttachmentQueue({
    scope: targetKey,
    upload: async (file) => {
      const data = new FormData();
      data.set("file", file);
      if (target?.roomId) data.set("roomId", target.roomId);
      if (target?.conversationId) data.set("conversationId", target.conversationId);
      return upload({ data });
    },
    discard: (path) => discard({ data: { path } }),
  });
  useEffect(() => {
    let cancelled = false;
    setText("");
    textRef.current = "";
    submittingRef.current = false;
    setSubmitting(false);
    setEmojiOpen(false);
    setEmojiError(null);
    setAvailable(false);
    if (me.kind === "user")
      void checkStorage()
        .then((result) => {
          if (!cancelled) setAvailable(result.available);
        })
        .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [targetKey, me.kind, checkStorage]);
  function selectFiles(selected: FileList | null) {
    if (!selected || !target || me.kind !== "user" || !available) return;
    queue.add(Array.from(selected));
    if (fileInput.current) fileInput.current.value = "";
  }
  const disabled =
    !enabled ||
    me.kind === "none" ||
    !target ||
    (!!target.conversationId && (me.kind !== "user" || canSend === false));
  const submit = () => {
    const body = textRef.current.trim();
    if ((!body && !queue.images.length) || disabled || queue.blocked || submittingRef.current) return;
    const uploads = queue.take();
    if (!uploads) return;
    const sentText = textRef.current;
    const scope = targetKey;
    submittingRef.current = true;
    setSubmitting(true);
    void Promise.resolve(sendMessage(body, undefined, uploads)).then((accepted) => {
      if (currentTarget.current !== scope) return;
      // A failed row owns the stable retry ID and attachments. Do not create a second send.
      // Older integrations return void after handing the message to the pending timeline.
      if (accepted !== false && textRef.current === sentText) { setText(""); textRef.current = ""; }
    }).catch(() => {
      if (currentTarget.current === scope) setEmojiError("Message could not be accepted. Your draft is saved; please retry.");
    }).finally(() => {
      if (currentTarget.current === scope) { submittingRef.current = false; setSubmitting(false); }
    });
  };
  return (
    <>
      <DraftImages
        images={queue.images}
        remove={queue.remove}
        retry={queue.retry}
        retryAll={queue.retryAll}
        clear={queue.clear}
      />
      {queue.error ? (
        <p role="alert" className="mx-auto mb-1 w-full min-w-0 text-xs text-alert">
          {queue.error}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-2 size-6"
            aria-label="Dismiss image error"
            title="Dismiss"
            onClick={queue.dismissError}
          >
            <X />
          </Button>
        </p>
      ) : null}
      {reply ? (
        <div className="mx-auto mb-1 flex w-full min-w-0 items-center gap-2 border-l-2 border-primary px-2">
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            Reply to {reply.senderName}: {reply.body}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Cancel reply"
            onClick={() => setReply(null)}
          >
            <X />
          </Button>
        </div>
      ) : null}
      {typing ? (
        <p role="status" className="mx-auto mb-1 w-full min-w-0 text-[10px]" style={{ color: '#6b7280' }}>
          Someone is typing…
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="mx-auto mb-1.5 w-full min-w-0 px-1 text-[10px] font-semibold text-alert"
        >
          {error}
        </p>
      ) : null}
      {emojiError ? (
        <p role="alert" className="mx-auto w-full min-w-0 text-xs text-alert">
          {emojiError}
        </p>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="chat-message-form flex w-full min-w-0 items-end gap-1.5 rounded-lg border border-border bg-surface-raised p-1.5 shadow-brand focus-within:border-primary/60"
      >
        <EmojiPicker
          disabled={disabled}
          open={emojiOpen}
          onOpenChange={setEmojiOpen}
          onSelect={(emoji) => {
            const input = textarea.current;
            const next = insertComposerEmoji(
              textRef.current,
              emoji,
              input?.selectionStart ?? textRef.current.length,
              input?.selectionEnd ?? textRef.current.length,
            );
            if (!next.inserted) {
              setEmojiError("Messages can contain at most 2,000 characters.");
              return;
            }
            setEmojiError(null);
            textRef.current = next.text;
            setText(next.text);
            notifyTyping();
            const scope = targetKey;
            requestAnimationFrame(() => {
              if (currentTarget.current !== scope) return;
              textarea.current?.focus();
              textarea.current?.setSelectionRange(next.cursor, next.cursor);
            });
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={
            disabled ||
            me.kind !== "user" ||
            !available ||
            queue.images.length >= ATTACHMENT_MAX_COUNT
          }
          aria-label="Attach a file"
          title={available ? "Attach a file" : "Private file storage is unavailable"}
          onClick={() => fileInput.current?.click()}
          className="shrink-0 text-muted-foreground"
        >
          <ChatActionIcon icon={Paperclip} purpose="Attach" />
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,video/mp4,video/webm,video/quicktime,video/x-matroska,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/aac,application/pdf,application/zip"
          multiple
          hidden
          onChange={(event) => void selectFiles(event.target.files)}
        />
        <textarea
          ref={textarea}
          disabled={disabled}
          aria-label="Message"
          placeholder={
            me.kind === "none"
              ? "Join as a guest to chat"
              : target
                ? `Message ${target.title}`
                : "Choose a room"
          }
          rows={1}
          maxLength={2000}
          value={text}
          onChange={(e) => {
            setEmojiError(null);
            textRef.current = e.target.value;
            setText(e.target.value);
            notifyTyping();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed sm:text-sm"
        />
        <Button
          type="submit"
          size="icon"
          disabled={disabled || submitting || queue.blocked || (!text.trim() && !queue.images.length)}
          aria-label="Send message"
          className="accent-button shrink-0"
        >
          <ChatActionIcon icon={Send} purpose="Send" />
        </Button>
      </form>
    </>
  );
}
