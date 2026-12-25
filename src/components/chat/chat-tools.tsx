import { checkOwnUsername } from "@/lib/auth/identity.functions";
import { toast } from "sonner";
import { NotificationSettings } from "@/components/notifications/notification-settings";
import { usernameSchema } from "@/lib/auth/identity";
import { nicknameSchema } from "@/lib/chat/nickname";
import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Flag,
  LogIn,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Reply,
  Settings,
  Shield,
  ShieldOff,
  SmilePlus,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createChatRoom,
  joinChatRoom,
  leaveChatRoom,
  inviteChatMember,
  editChatMessage,
  deleteChatMessage,
  reportChatMessage,
  moderateChat,
  setChatBlock,
  getChatProfile,
  saveChatProfile,
  getChatUserSettings,
  setChatDmPrivacy,
} from "@/lib/chat/chat.functions";
import type { UiMessage } from "@/hooks/use-yaarzo-chat";
import { useChat } from "./chat-context";
import { useOperationFence } from "@/lib/chat/operation-fence";
import { useChatAuthState } from "./auth-state";
import { ProfilePicker } from "@/components/social/profile-picker";

export function RoomTools() {
  const { me, rooms, target, refreshChatData, setTarget, canModerate } = useChat();
  const create = useServerFn(createChatRoom),
    join = useServerFn(joinChatRoom),
    leave = useServerFn(leaveChatRoom),
    invite = useServerFn(inviteChatMember);
  const [mode, setMode] = useState<"create" | "join" | "leave" | "invite" | null>(null);
  const [name, setName] = useState(""),
    [slug, setSlug] = useState(""),
    [description, setDescription] = useState(""),
    [password, setPassword] = useState(""),
    [roomId, setRoomId] = useState(""),
    [userId, setUserId] = useState("");
  const [privateRoom, setPrivateRoom] = useState(true),
    [moderator, setModerator] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const room = rooms.find((r) => r.id === target?.roomId);
  const { revision } = useChatAuthState();
  const actorKey = me.kind === "none" ? "none" : `${me.kind}:${me.id}`;
  const fence = useOperationFence(
    `${revision}:${actorKey}:${target?.roomId}:${target?.conversationId}:${mode}`,
  );
  useEffect(() => {
    setMode(null);
    setBusy(false);
    setError(null);
  }, [revision, actorKey, target?.roomId, target?.conversationId]);
  if (me.kind !== "user") return null;
  const choose = (next: typeof mode) => {
    setMode(next);
    setError(null);
    setRoomId(target?.roomId ?? "");
    setPassword("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const current = fence.capture();
    try {
      if (mode === "create") {
        const r = await create({
          data: { name, slug, description, private: privateRoom, password: password || null },
        });
        if (!current()) return;
        if (!r.ok) return setError(r.error);
        await refreshChatData();
        if (!current()) return;
        setTarget({ roomId: r.data, conversationId: null, title: name });
      } else if (mode === "join") {
        const r = await join({ data: { roomId, password: password || null } });
        if (!current()) return;
        if (!r.ok) return setError(r.error);
        if (r.data === "denied")
          return setError(
            "Room access denied. Check the password or ask the owner for an invitation.",
          );
        await refreshChatData();
      } else if (mode === "leave" && target?.roomId) {
        const r = await leave({ data: { roomId: target.roomId } });
        if (!current()) return;
        if (!r.ok) return setError(r.error);
        setTarget(null);
        await refreshChatData();
      } else if (mode === "invite" && target?.roomId) {
        const r = await invite({
          data: { roomId: target.roomId, userId, role: moderator ? "moderator" : "member" },
        });
        if (!current()) return;
        if (!r.ok) return setError(r.error);
        await refreshChatData();
      }
      if (current()) setMode(null);
    } catch {
      if (current())
        setError("That action couldn't be completed. Check the details and try again.");
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Room actions"
            title="Room actions"
            className="size-8 text-muted-foreground"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => choose("create")}>
            <Plus /> Create room
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => choose("join")}>
            <LogIn /> Join room
          </DropdownMenuItem>
          {room?.isMember ? (
            <DropdownMenuItem onSelect={() => choose("leave")}>
              <LogOut /> Leave room
            </DropdownMenuItem>
          ) : null}
          {canModerate && target?.roomId ? (
            <DropdownMenuItem onSelect={() => choose("invite")}>
              <UserPlus /> Add member
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open) setMode(null);
        }}
      >
        <DialogContent className="max-w-[min(420px,calc(100vw-24px))]">
          <DialogHeader>
            <DialogTitle>
              {mode === "create"
                ? "Create room"
                : mode === "join"
                  ? "Join room"
                  : mode === "invite"
                    ? "Add member"
                    : "Leave room"}
            </DialogTitle>
            <DialogDescription>
              {mode === "leave"
                ? `Leave ${target?.title ?? "this room"}?`
                : mode === "join"
                  ? "Room invitation"
                  : mode === "invite"
                    ? target?.title
                    : "New Yaarzo room"}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            {mode === "create" ? (
              <>
                <Label htmlFor="room-name">Name</Label>
                <Input
                  id="room-name"
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, ""),
                    );
                  }}
                />
                <Label htmlFor="room-slug">Room code</Label>
                <Input
                  id="room-slug"
                  required
                  pattern="[a-z0-9-]{2,40}"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
                <Label htmlFor="room-description">Description</Label>
                <Textarea
                  id="room-description"
                  maxLength={280}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <div className="flex items-center justify-between">
                  <Label htmlFor="private-room">Private room</Label>
                  <Switch
                    id="private-room"
                    checked={privateRoom}
                    onCheckedChange={setPrivateRoom}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="disappearing-messages">Disappearing messages</Label>
                  <Switch id="disappearing-messages" checked={false} disabled />
                </div>
                <p className="text-xs text-muted-foreground">
                  Unavailable until secure room expiry is approved.
                </p>
              </>
            ) : null}
            {mode === "join" ? (
              <>
                <Label htmlFor="join-room-id">Room ID</Label>
                <Input
                  id="join-room-id"
                  required
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                />
              </>
            ) : null}
            {(mode === "create" && privateRoom) || mode === "join" ? (
              <>
                <Label htmlFor="room-password">Password</Label>
                <Input
                  id="room-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </>
            ) : null}
            {mode === "invite" ? (
              <>
                <Label htmlFor="invite-user-id">User ID</Label>
                <ProfilePicker value={userId} onChange={setUserId} />
                <div className="flex items-center justify-between">
                  <Label htmlFor="invite-mod">Moderator</Label>
                  <Switch id="invite-mod" checked={moderator} onCheckedChange={setModerator} />
                </div>
              </>
            ) : null}
            {target?.roomId && mode === "invite" ? (
              <p className="break-all text-xs text-muted-foreground">Room ID: {target.roomId}</p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={busy} className="w-full">
              {mode === "create"
                ? "Create room"
                : mode === "join"
                  ? "Join room"
                  : mode === "invite"
                    ? "Add member"
                    : "Leave room"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProfileSettings({ open: controlledOpen, onOpenChange, hideTrigger = false }: { open?: boolean; onOpenChange?: (open: boolean) => void; hideTrigger?: boolean } = {}) {
  const { me, refreshChatData } = useChat();
  const accountId = me.kind === "user" ? me.id : null;
  const checkName = useServerFn(checkOwnUsername);
  const [nameAvailability, setNameAvailability] = useState<string | null>(null);
  const getProfile = useServerFn(getChatProfile),
    saveProfile = useServerFn(saveChatProfile),
    getSettings = useServerFn(getChatUserSettings),
    setPrivacy = useServerFn(setChatDmPrivacy),
    block = useServerFn(setChatBlock);
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false);
  const [name, setName] = useState(""),
    [username, setUsername] = useState(""),
    [bio, setBio] = useState(""),
    [privacy, setPrivacyValue] = useState<"everyone" | "nobody">("everyone"),
    [gender, setGender] = useState<"male" | "female" | "other">("other");
  const [blockedIds, setBlockedIds] = useState<string[]>([]),
    [allowNobody, setAllowNobody] = useState(false),
    [error, setError] = useState<string | null>(null);
  const { revision } = useChatAuthState();
  const fence = useOperationFence(`${revision}:${accountId}:${open}`);
  useEffect(() => {
    setOpen(false);
    setBusy(false);
    setError(null);
    setBlockedIds([]);
  }, [revision, accountId]);
  useEffect(() => {
    if (!open || me.kind !== "user") return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([getProfile(), getSettings()])
      .then(([p, s]) => {
        if (cancelled) return;
        if (p.ok) {
          setName(p.data.display_name);
          setUsername(p.data.username ?? "");
          setBio(p.data.bio ?? "");
          setGender(
            p.data.gender === "male" || p.data.gender === "female" ? p.data.gender : "other",
          );
        } else setError(p.error);
        setPrivacyValue(s.privacy);
        setBlockedIds(s.blockedIds);
        setAllowNobody(s.allowNobody);
      })
      .catch(() => {
        if (!cancelled) setError("Settings couldn't be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, me.kind, accountId, getProfile, getSettings]);
  if (me.kind !== "user") return null;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (username) {
      const checked = usernameSchema.safeParse(username);
      if (!checked.success) { setError(checked.error.issues[0]?.message ?? "Check your username."); return; }
    }
    const nickname = nicknameSchema.safeParse(name);
    if (!nickname.success) { setError(nickname.error.issues[0]?.message ?? "Check your nickname."); return; }
    setBusy(true);
    setError(null);
    const current = fence.capture();
    try {
      const p = await saveProfile({
        data: { displayName: nickname.data, username: username || null, bio, gender },
      });
      if (!current()) return;
      if (!p.ok) return setError(p.error);
      const s = await setPrivacy({ data: { value: privacy } });
      if (!current()) return;
      if (!s.ok) return setError(s.error);
      await refreshChatData();
      if (!current()) return;
      toast.success("Profile saved. Your username is up to date.");
      setOpen(false);
    } catch {
      if (current()) setError("Settings couldn't be saved.");
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <>
      {!hideTrigger ? <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="mt-2 h-8 w-full text-[10px]"
      >
        <Settings className="size-3" /> Profile & chat settings
      </Button> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[min(440px,calc(100vw-24px))] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Profile & chat settings</DialogTitle>
            <DialogDescription>{me.name}</DialogDescription>
          </DialogHeader>
          {loading ? (
            <p role="status">Loading…</p>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={40}
              />
              <Label htmlFor="profile-username">Username</Label>
              <Input
                id="profile-username"
                value={username}
                onChange={(e) => { setUsername(e.target.value); setNameAvailability(null); }}
                onBlur={() => { const value = usernameSchema.safeParse(username); if (!value.success) { setNameAvailability(value.error.issues[0]?.message ?? "Check your username."); return; } void checkName({ data: value.data }).then((r) => setNameAvailability(r.available ? "Username is available." : "This username is unavailable.")).catch(() => setNameAvailability("Availability could not be checked.")); }}
                pattern="[A-Za-z0-9_]{2,40}"
                minLength={2}
                maxLength={40}
              />
              <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={() => document.getElementById("profile-username")?.focus()}>Edit Username</Button>
              {nameAvailability ? <p role="status" className="text-xs text-muted-foreground">{nameAvailability}</p> : null}
              <Label htmlFor="profile-bio">Bio</Label>
              <Textarea
                id="profile-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={280}
              />
              <Label>Gender</Label>
              <Select
                value={gender}
                onValueChange={(v) => {
                  if (v === "male" || v === "female" || v === "other") setGender(v);
                }}
              >
                <SelectTrigger aria-label="Profile gender">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Label>Direct messages</Label>
              <Select
                value={privacy}
                onValueChange={(v) => {
                  if (v === "everyone" || v === "nobody") setPrivacyValue(v);
                }}
              >
                <SelectTrigger aria-label="DM privacy">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="everyone">Everyone</SelectItem>
                  {allowNobody || privacy === "nobody" ? (
                    <SelectItem value="nobody">Nobody</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
              {blockedIds.length ? (
                <div className="space-y-2">
                  <Label>Blocked users</Label>
                  {blockedIds.map((id) => (
                    <div key={id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {id}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={async () => {
                          const current = fence.capture();
                          setBusy(true);
                          try {
                            const r = await block({ data: { userId: id, blocked: false } });
                            if (!current()) return;
                            if (r.ok) setBlockedIds((ids) => ids.filter((x) => x !== id));
                            else setError(r.error);
                          } catch {
                            if (current()) setError("The user could not be unblocked.");
                          } finally {
                            if (current()) setBusy(false);
                          }
                        }}
                      >
                        Unblock
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
              {error ? (
                <p role="alert" className="text-sm text-alert">
                  {error}
                </p>
              ) : null}
              <Button type="submit" disabled={busy} className="w-full">
                <Check /> Save settings
              </Button>
            </form>
          )}
          <NotificationSettings />
        </DialogContent>
      </Dialog>
    </>
  );
}

export function MessageActions({ message: m }: { message: UiMessage }) {
  const {
    me,
    target,
    canModerate,
    setReply,
    toggleReaction,
    refreshMessages,
    refreshChatData,
    setError,
  } = useChat();
  const edit = useServerFn(editChatMessage),
    remove = useServerFn(deleteChatMessage),
    report = useServerFn(reportChatMessage),
    moderate = useServerFn(moderateChat),
    block = useServerFn(setChatBlock);
  const [mode, setMode] = useState<"edit" | "delete" | "report" | "moderate" | "block" | null>(
      null,
    ),
    [body, setBody] = useState(""),
    [reason, setReason] = useState(""),
    [minutes, setMinutes] = useState(""),
    [action, setAction] = useState<
      "warn" | "mute" | "unmute" | "kick" | "ban" | "unban" | "delete_message"
    >("warn"),
    [busy, setBusy] = useState(false),
    [error, setLocalError] = useState<string | null>(null);
  const { revision } = useChatAuthState();
  const actorKey = me.kind === "none" ? "none" : `${me.kind}:${me.id}`;
  const fence = useOperationFence(
    `${revision}:${actorKey}:${target?.roomId}:${target?.conversationId}:${m.id}:${mode}`,
  );
  useEffect(() => {
    setMode(null);
    setBusy(false);
    setLocalError(null);
  }, [revision, actorKey, target?.roomId, target?.conversationId]);
  const mine =
    me.kind === "user"
      ? m.senderUserId === me.id
      : me.kind === "guest"
        ? m.senderGuestId === me.id
        : false;
  if (m.state || m.deletedAt || me.kind === "none") return null;
  const choose = (v: typeof mode) => {
    setMode(v);
    setLocalError(null);
    setBody(m.body ?? "");
    setReason("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setLocalError(null);
    const current = fence.capture();
    try {
      const r =
        mode === "edit"
          ? await edit({ data: { messageId: m.id, body } })
          : mode === "delete"
            ? await remove({ data: { messageId: m.id } })
            : mode === "report"
              ? await report({ data: { messageId: m.id, reason } })
              : mode === "block" && m.senderUserId
                ? await block({ data: { userId: m.senderUserId, blocked: true } })
                : mode === "moderate"
                  ? await moderate({
                      data: {
                        roomId: target?.roomId ?? null,
                        messageId: m.id,
                        action,
                        reason,
                        minutes: minutes ? Number(minutes) : null,
                      },
                    })
                  : null;
      if (!current()) return;
      if (!r) return setLocalError("Choose an action before continuing.");
      if (!r.ok) return setLocalError(r.error);
      if (mode === "block") await refreshChatData();
      if (!current()) return;
      setMode(null);
      setError(null);
      refreshMessages();
    } catch {
      if (current()) setLocalError("That action couldn't be completed.");
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Actions for message from ${m.senderName}`}
            className="size-7 text-muted-foreground"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {me.kind === "user" ? (
            <div className="flex gap-1 p-1">
              {["❤️", "🔥", "💔", "😂"].map((emoji) => (
                <DropdownMenuItem
                  key={emoji}
                  aria-label={`React ${emoji}`}
                  onSelect={() => void toggleReaction(m.id, emoji)}
                  className="px-2 text-base"
                >
                  {emoji}
                </DropdownMenuItem>
              ))}
            </div>
          ) : null}
          <DropdownMenuItem onSelect={() => setReply(m)}>
            <Reply /> Reply
          </DropdownMenuItem>
          {mine ? (
            <>
              <DropdownMenuItem onSelect={() => choose("edit")}>
                <Pencil /> Edit message
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => choose("delete")}>
                <Trash2 /> Delete message
              </DropdownMenuItem>
            </>
          ) : null}
          {!mine && me.kind === "user" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => choose("report")}>
                <Flag /> Report message
              </DropdownMenuItem>
              {m.senderUserId ? (
                <DropdownMenuItem onSelect={() => choose("block")}>
                  <ShieldOff /> Block {m.senderName}
                </DropdownMenuItem>
              ) : null}
            </>
          ) : null}
          {canModerate ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => choose("moderate")}>
                <Shield /> Moderate
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open) setMode(null);
        }}
      >
        <DialogContent className="max-w-[min(420px,calc(100vw-24px))]">
          <DialogHeader>
            <DialogTitle>
              {mode === "edit"
                ? "Edit message"
                : mode === "delete"
                  ? "Delete message"
                  : mode === "report"
                    ? "Report message"
                    : mode === "block"
                      ? `Block ${m.senderName}`
                      : "Moderate"}
            </DialogTitle>
            <DialogDescription>{m.senderName}'s message</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            {mode === "edit" ? (
              <Textarea
                aria-label="Edited message"
                required
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            ) : (
              <p className="max-h-24 overflow-y-auto break-words text-sm text-muted-foreground">
                {m.body}
              </p>
            )}
            {mode === "moderate" ? (
              <>
                <Select value={action} onValueChange={(v) => setAction(v as typeof action)}>
                  <SelectTrigger aria-label="Moderation action">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(
                      ["warn", "mute", "unmute", "kick", "ban", "unban", "delete_message"] as const
                    ).map((a) => (
                      <SelectItem key={a} value={a}>
                        {a.replace("_", " ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Label htmlFor={`duration-${m.id}`}>Duration in minutes (optional)</Label>
                <Input
                  id={`duration-${m.id}`}
                  type="number"
                  min={1}
                  max={525600}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                />
              </>
            ) : null}
            {mode === "report" || mode === "moderate" ? (
              <Textarea
                aria-label="Reason"
                placeholder="Reason"
                minLength={mode === "report" ? 3 : undefined}
                required={mode === "report"}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={busy} className="w-full">
              {mode === "edit"
                ? "Save message"
                : mode === "delete"
                  ? "Delete message"
                  : mode === "report"
                    ? "Submit report"
                    : mode === "block"
                      ? "Block user"
                      : "Apply action"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
