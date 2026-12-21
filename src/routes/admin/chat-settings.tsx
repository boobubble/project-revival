import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { useChatAuthState } from "@/components/chat/auth-state";

import { AdminPageHeader, AdminSection, AdminStatus } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  RATE_LIMIT_ACTIONS,
  chatAdminSettingsSchema,
  rateLimitLabels,
  type AdminResult,
  type ChatAdminSettings,
  type ChatBehaviourSettings,
  type ChatSettingsUpdate,
  type RateLimitAction,
} from "@/lib/chat/chat-settings";
import {
  getChatAdminSettings,
  listChatSettingsAudit,
  setChatRoomGuestAccess,
  updateChatAdminSettings,
} from "@/lib/chat/chat-settings.functions";

export const Route = createFileRoute("/admin/chat-settings")({
  head: () => ({
    meta: [
      { title: "Chat Settings — Yaarzo Admin" },
      { name: "description", content: "Internal Yaarzo chat limits, durations and access rules." },
      { property: "og:title", content: "Chat Settings — Yaarzo Admin" },
      {
        property: "og:description",
        content: "Internal Yaarzo chat limits, durations and access rules.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "googlebot", content: "noindex, nofollow" },
    ],
  }),
  component: ChatSettingsPage,
});

// Shown ONLY as a read-only preview while the live settings can't be loaded.
// These mirror the values the v4 migration seeds; they are never enforced here.
const MIGRATION_SEED_PREVIEW: ChatAdminSettings = {
  settings: {
    guest_session_hours: 24,
    kick_minutes: 10,
    message_edit_mode: "anytime",
    message_edit_window_minutes: 15,
    guest_access_enabled: true,
    new_public_rooms_allow_guests: true,
    dm_allow_nobody_option: true,
    dm_default_privacy: "everyone",
    private_room_creation: "registered",
    private_room_join: "password_or_invite",
  },
  rate_limits: {
    message: { max_count: 5, window_seconds: 10 },
    guest_session_ip: { max_count: 5, window_seconds: 3600 },
    room_create: { max_count: 5, window_seconds: 3600 },
    private_room_join: { max_count: 5, window_seconds: 60 },
    dm_create: { max_count: 20, window_seconds: 3600 },
    report: { max_count: 10, window_seconds: 3600 },
    reaction: { max_count: 30, window_seconds: 60 },
  },
  rooms: [],
};

type LoadState =
  | { kind: "loading" }
  | { kind: "live"; data: ChatAdminSettings }
  | { kind: "blocked"; title: string; message: string };

function describeWindow(seconds: number) {
  if (seconds % 3600 === 0) return `${seconds / 3600} h`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds} s`;
}

function ChatSettingsPage() {
  const queryClient = useQueryClient();
  const { revision } = useChatAuthState();
  const currentRevision = useRef(revision);
  currentRevision.current = revision;
  const settingsKey = useMemo(() => ["admin", "chat-settings", revision] as const, [revision]);
  const auditKey = useMemo(() => [...settingsKey, "audit"] as const, [settingsKey]);
  useEffect(() => {
    queryClient.removeQueries({
      queryKey: ["admin", "chat-settings"],
      predicate: (query) => query.queryKey[2] !== revision,
    });
  }, [queryClient, revision]);
  const fetchSettings = useServerFn(getChatAdminSettings);
  const fetchAudit = useServerFn(listChatSettingsAudit);
  const saveSettings = useServerFn(updateChatAdminSettings);
  const saveRoomGuests = useServerFn(setChatRoomGuestAccess);

  const settingsQuery = useQuery({
    queryKey: settingsKey,
    queryFn: () => fetchSettings(),
    retry: false,
  });
  const live = settingsQuery.data?.ok === true;
  const auditQuery = useQuery({
    queryKey: auditKey,
    queryFn: () => fetchAudit(),
    enabled: live,
    retry: false,
  });

  const state: LoadState = useMemo(() => {
    if (settingsQuery.isPending) return { kind: "loading" };
    if (settingsQuery.isError) {
      return {
        kind: "blocked",
        title: "Sign in as an admin",
        message: "Live chat settings load once you're signed in with an admin account.",
      };
    }
    const result = settingsQuery.data;
    if (result?.ok) return { kind: "live", data: result.data };
    const reason = result?.reason;
    return {
      kind: "blocked",
      title:
        reason === "not_installed"
          ? "Waiting for database approval"
          : reason === "forbidden"
            ? "Admins only"
            : "Settings unavailable",
      message: result?.message ?? "Chat settings are unavailable right now.",
    };
  }, [settingsQuery.isPending, settingsQuery.isError, settingsQuery.data]);

  const source = state.kind === "live" ? state.data : MIGRATION_SEED_PREVIEW;
  const [draft, setDraft] = useState<ChatAdminSettings>(source);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  useEffect(() => setDraft(source), [source]);
  useEffect(() => setNotice(null), [revision]);

  const changes = useMemo(() => diffSettings(source, draft), [source, draft]);
  const changeCount =
    Object.keys(changes.settings ?? {}).length + Object.keys(changes.rate_limits ?? {}).length;
  const draftValid = useMemo(() => chatAdminSettingsSchema.safeParse(draft).success, [draft]);

  const save = useMutation({
    mutationFn: async (data: ChatSettingsUpdate) => ({
      revision,
      result: await saveSettings({ data }),
    }),
    onSuccess: ({ revision: actorRevision, result }) => {
      if (actorRevision !== currentRevision.current) return;
      if (result.ok) {
        queryClient.setQueryData(settingsKey, result);
        void queryClient.invalidateQueries({ queryKey: auditKey });
        setNotice({ tone: "success", text: "Saved. New limits apply to the next chat request." });
      } else {
        setNotice({ tone: "danger", text: result.message });
      }
    },
    onError: () =>
      setNotice({
        tone: "danger",
        text: "Couldn't save. Check you're still signed in as an admin.",
      }),
  });

  const roomGuests = useMutation({
    mutationFn: async (data: { roomId: string; allowed: boolean }) => ({
      revision,
      result: await saveRoomGuests({ data }),
    }),
    onSuccess: ({ revision: actorRevision, result }) => {
      if (actorRevision !== currentRevision.current) return;
      if (!result.ok) setNotice({ tone: "danger", text: result.message });
      void queryClient.invalidateQueries({ queryKey: settingsKey });
    },
    onError: () =>
      setNotice({ tone: "danger", text: "Couldn't update room guest access. Please try again." }),
  });

  const editable = state.kind === "live" && !save.isPending;
  const s = draft.settings;
  const setS = <K extends keyof ChatBehaviourSettings>(key: K, value: ChatBehaviourSettings[K]) =>
    setDraft((d) => ({ ...d, settings: { ...d.settings, [key]: value } }));
  const setLimit = (
    action: RateLimitAction,
    field: "max_count" | "window_seconds",
    value: number,
  ) =>
    setDraft((d) => ({
      ...d,
      rate_limits: { ...d.rate_limits, [action]: { ...d.rate_limits[action], [field]: value } },
    }));

  return (
    <>
      <AdminPageHeader
        title="Chat Settings"
        description="Limits, durations and access rules for Yaarzo chat. Changes apply to the next request — no release needed."
        actions={
          <>
            <Button
              variant="outline"
              disabled={!editable || changeCount === 0}
              onClick={() => setDraft(source)}
            >
              Discard
            </Button>
            <Button
              disabled={!editable || changeCount === 0 || !draftValid}
              onClick={() => {
                setNotice(null);
                save.mutate(changes);
              }}
            >
              {save.isPending
                ? "Saving…"
                : changeCount > 0
                  ? `Save ${changeCount} change${changeCount === 1 ? "" : "s"}`
                  : "Save"}
            </Button>
          </>
        }
      />

      {state.kind === "loading" && <StatusBar tone="info" title="Loading live settings…" />}
      {state.kind === "blocked" && (
        <StatusBar
          tone="warning"
          title={state.title}
          text={`${state.message} Showing the default values read-only.`}
        />
      )}
      {state.kind === "live" && (
        <StatusBar
          tone="success"
          title="Live settings"
          text="Values below are the ones the chat enforces now."
        />
      )}
      {notice && <StatusBar tone={notice.tone} title={notice.text} />}

      <div className="grid gap-4 xl:grid-cols-2">
        <AdminSection
          title="Rate limits"
          description="How many times an action is allowed per time window."
          className="xl:col-span-2"
        >
          <div className="divide-y">
            {RATE_LIMIT_ACTIONS.map((action) => {
              const rule = draft.rate_limits[action];
              return (
                <div
                  key={action}
                  className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{rateLimitLabels[action].label}</p>
                    <p className="text-xs text-muted-foreground">
                      {rateLimitLabels[action].help} Now: {rule.max_count} per{" "}
                      {describeWindow(rule.window_seconds)}.
                    </p>
                  </div>
                  <div className="flex items-end gap-2">
                    <NumberField
                      id={`${action}-max`}
                      label="Max"
                      value={rule.max_count}
                      min={1}
                      max={10000}
                      disabled={!editable}
                      onChange={(v) => setLimit(action, "max_count", v)}
                    />
                    <span className="pb-2 text-xs text-muted-foreground">per</span>
                    <NumberField
                      id={`${action}-window`}
                      label="Seconds"
                      value={rule.window_seconds}
                      min={1}
                      max={86400}
                      disabled={!editable}
                      onChange={(v) => setLimit(action, "window_seconds", v)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </AdminSection>

        <AdminSection title="Durations">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <NumberField
              id="guest-hours"
              label="Guest session length (hours)"
              value={s.guest_session_hours}
              min={1}
              max={168}
              disabled={!editable}
              onChange={(v) => setS("guest_session_hours", v)}
              wide
            />
            <NumberField
              id="kick-minutes"
              label="Kick / temporary ban (minutes)"
              value={s.kick_minutes}
              min={1}
              max={10080}
              disabled={!editable}
              onChange={(v) => setS("kick_minutes", v)}
              wide
            />
          </div>
        </AdminSection>

        <AdminSection title="Message editing">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <ChoiceField
              id="edit-mode"
              label="Authors can edit"
              value={s.message_edit_mode}
              disabled={!editable}
              options={[
                ["anytime", "Any time"],
                ["within_window", "Within a time window"],
                ["disabled", "Editing off"],
              ]}
              onChange={(v) => setS("message_edit_mode", v)}
            />
            <NumberField
              id="edit-window"
              label="Edit window (minutes)"
              value={s.message_edit_window_minutes}
              min={1}
              max={1440}
              disabled={!editable || s.message_edit_mode !== "within_window"}
              onChange={(v) => setS("message_edit_window_minutes", v)}
              wide
            />
          </div>
        </AdminSection>

        <AdminSection title="Guest access">
          <div className="divide-y">
            <SwitchRow
              id="guest-access"
              label="Allow guests on Yaarzo"
              help="Off blocks every guest sign-in, read and message."
              checked={s.guest_access_enabled}
              disabled={!editable}
              onChange={(v) => setS("guest_access_enabled", v)}
            />
            <SwitchRow
              id="guest-default"
              label="New public rooms allow guests"
              help="Default for rooms created from now on."
              checked={s.new_public_rooms_allow_guests}
              disabled={!editable}
              onChange={(v) => setS("new_public_rooms_allow_guests", v)}
            />
            {state.kind === "live" &&
              draft.rooms
                .filter((r) => r.visibility === "public")
                .map((room) => (
                  <SwitchRow
                    key={room.id}
                    id={`room-${room.id}`}
                    label={room.name}
                    help="Guests in this public room (saves immediately)."
                    checked={room.allow_guests}
                    disabled={roomGuests.isPending}
                    onChange={(v) => roomGuests.mutate({ roomId: room.id, allowed: v })}
                  />
                ))}
          </div>
        </AdminSection>

        <AdminSection title="DM privacy">
          <div className="divide-y">
            <SwitchRow
              id="dm-nobody"
              label='Users may choose "No one can DM me"'
              help="Turning this off never removes a choice a user already made."
              checked={s.dm_allow_nobody_option}
              disabled={!editable}
              onChange={(v) => setS("dm_allow_nobody_option", v)}
            />
            <div className="p-4">
              <ChoiceField
                id="dm-default"
                label="Default for users who haven't chosen"
                value={s.dm_default_privacy}
                disabled={!editable}
                options={[
                  ["everyone", "Anyone can DM"],
                  ["nobody", "No one can DM"],
                ]}
                onChange={(v) => setS("dm_default_privacy", v)}
              />
            </div>
          </div>
        </AdminSection>

        <AdminSection title="Private rooms">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <ChoiceField
              id="private-create"
              label="Who can create private rooms"
              value={s.private_room_creation}
              disabled={!editable}
              options={[
                ["registered", "Any registered user"],
                ["staff_only", "Staff only"],
              ]}
              onChange={(v) => setS("private_room_creation", v)}
            />
            <ChoiceField
              id="private-join"
              label="How people join"
              value={s.private_room_join}
              disabled={!editable}
              options={[
                ["password_or_invite", "Password or invite"],
                ["invite_only", "Invite only"],
              ]}
              onChange={(v) => setS("private_room_join", v)}
            />
          </div>
        </AdminSection>

        <AdminSection
          title="Change history"
          description="Every saved change, newest first."
          className="xl:col-span-2"
        >
          {!live ? (
            <p className="p-4 text-sm text-muted-foreground">Available once live settings load.</p>
          ) : auditQuery.isPending ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">
              Loading change history…
            </p>
          ) : auditQuery.isError || (auditQuery.data && !auditQuery.data.ok) ? (
            <p role="alert" className="p-4 text-sm text-alert">
              Change history couldn't be loaded. Please try again.
            </p>
          ) : auditQuery.data?.ok && auditQuery.data.data.length > 0 ? (
            <ul className="divide-y">
              {auditQuery.data.data.map((entry, i) => (
                <li
                  key={`${entry.changed_at}-${entry.setting}-${i}`}
                  className="grid gap-1 px-4 py-3 text-sm md:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium">{entry.setting}</span>: {entry.old_value} →{" "}
                    {entry.new_value}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {entry.changed_by_name ?? "Unknown admin"} ·{" "}
                    {new Date(entry.changed_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">No changes yet.</p>
          )}
        </AdminSection>
      </div>
    </>
  );
}

function diffSettings(base: ChatAdminSettings, next: ChatAdminSettings): ChatSettingsUpdate {
  const settings: Record<string, unknown> = {};
  for (const key of Object.keys(next.settings) as (keyof ChatBehaviourSettings)[]) {
    if (next.settings[key] !== base.settings[key]) settings[key] = next.settings[key];
  }
  const rateLimits: Record<string, { max_count?: number; window_seconds?: number }> = {};
  for (const action of RATE_LIMIT_ACTIONS) {
    const a = base.rate_limits[action];
    const b = next.rate_limits[action];
    const change: { max_count?: number; window_seconds?: number } = {};
    if (a.max_count !== b.max_count) change.max_count = b.max_count;
    if (a.window_seconds !== b.window_seconds) change.window_seconds = b.window_seconds;
    if (Object.keys(change).length > 0) rateLimits[action] = change;
  }
  const out: ChatSettingsUpdate = {};
  if (Object.keys(settings).length > 0)
    out.settings = settings as NonNullable<ChatSettingsUpdate["settings"]>;
  if (Object.keys(rateLimits).length > 0)
    out.rate_limits = rateLimits as NonNullable<ChatSettingsUpdate["rate_limits"]>;
  return out;
}

function StatusBar({
  tone,
  title,
  text,
}: {
  tone: "success" | "warning" | "danger" | "info";
  title: string;
  text?: string;
}) {
  return (
    <div className="mb-4 flex flex-col gap-1 rounded-md border bg-card px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span>
        <span className="font-medium">{title}</span>
        {text && <span className="text-muted-foreground"> {text}</span>}
      </span>
      <AdminStatus tone={tone}>
        {tone === "success"
          ? "OK"
          : tone === "warning"
            ? "Read-only"
            : tone === "danger"
              ? "Error"
              : "Loading"}
      </AdminStatus>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  min,
  max,
  disabled,
  onChange,
  wide,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (v: number) => void;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "space-y-1.5" : "w-24 space-y-1"}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={Number.isFinite(value) ? value : ""}
        disabled={disabled}
        onChange={(e) =>
          onChange(e.target.value === "" ? Number.NaN : Math.trunc(Number(e.target.value)))
        }
      />
      {Number.isFinite(value) && (value < min || value > max) ? (
        <p className="text-xs text-alert">
          Use {min}–{max}.
        </p>
      ) : !Number.isFinite(value) ? (
        <p className="text-xs text-alert">Enter a number.</p>
      ) : null}
    </div>
  );
}

function ChoiceField<T extends string>({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: [T, string][];
  disabled: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Select value={value} disabled={disabled} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, text]) => (
            <SelectItem key={v} value={v}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SwitchRow({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{help}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}
