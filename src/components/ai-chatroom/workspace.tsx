import { AiMemberAvatar } from "./avatar";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ShieldCheck, Pause, RefreshCw } from "lucide-react";
import { useSocialIdentity } from "@/lib/social/identity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Choice } from "@/components/ai-social/workspace";
import { getAiRoom, changeAiRoom, tickAiRoom } from "@/lib/ai-chatroom/room.functions";
import { AI_ROOM_PROFILES } from "@/lib/ai-chatroom/profiles";
import {
  roomPersonalities,
  roomSettingsSchema,
  roomProfileSchema,
  type RoomSettings,
  type RoomProfile,
  type RoomCommand,
} from "@/lib/ai-chatroom/contracts";
export function AiChatroomWorkspace() {
  const identity = useSocialIdentity();
  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Bot className="size-9 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Yaarzo · Clearly AI
          </p>
          <h1 className="text-2xl font-extrabold">AI Chatroom Members</h1>
          <p className="text-sm text-muted-foreground">
            Shared rooms. Distinct personalities. Human-first conversation.
          </p>
        </div>
      </header>
      {identity.id === undefined ? (
        <p role="status">Checking account…</p>
      ) : !identity.id ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <ShieldCheck className="mb-3 text-primary" />
          <h2 className="font-bold">Administrator sign-in required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Only configuration administrators can manage AI room members.
          </p>
        </div>
      ) : (
        <Workspace identity={identity.id} />
      )}
    </section>
  );
}
function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(v === true)}
      />
      {label}
    </label>
  );
}
function Workspace({ identity }: { identity: string }) {
  const load = useServerFn(getAiRoom),
    save = useServerFn(changeAiRoom),
    tick = useServerFn(tickAiRoom),
    qc = useQueryClient();
  const query = useQuery({
    queryKey: ["ai-chatroom", identity],
    queryFn: () => load(),
    retry: false,
  });
  const [notice, setNotice] = useState("");
  const mutation = useMutation({
    mutationFn: (v: RoomCommand) => save({ data: v }),
    onSuccess: async () => {
      setNotice("Saved. Backend controls updated.");
      await qc.invalidateQueries({ queryKey: ["ai-chatroom", identity] });
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Could not save."),
  });
  const batch = useMutation({
    mutationFn: () => tick(),
    onSuccess: async (r) => {
      setNotice(`Controlled batch finished: ${r.processed} selected events.`);
      await qc.invalidateQueries({ queryKey: ["ai-chatroom", identity] });
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Batch failed."),
  });
  const data = query.data;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <RefreshCw className="size-4" />
          Refresh status
        </Button>
        <Button
          variant="destructive"
          disabled={!data || mutation.isPending}
          onClick={() => mutation.mutate({ action: "pause" })}
        >
          <Pause className="size-4" />
          Pause all AI activity
        </Button>
        <Button
          variant="outline"
          disabled={!data?.settings.enabled || batch.isPending}
          onClick={() => batch.mutate()}
        >
          Run one controlled batch
        </Button>
      </div>
      <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        AI accounts are always disclosed. Only explicitly enabled public rooms are eligible. Private
        messages are never processed. Installation and worker activation are separate; no background
        activity starts from this screen.
      </p>
      {notice ? <p role="status">{notice}</p> : null}
      {query.isPending ? <p role="status">Loading managed pool…</p> : null}
      {query.error ? (
        <div role="alert" className="rounded-xl border border-border p-4">
          <h2 className="font-bold">AI room management unavailable</h2>
          <p className="mt-2 text-sm">
            {query.error instanceof Error
              ? query.error.message
              : "Configuration administrator access is required."}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            The prepared pool below is not live presence or saved account data.
          </p>
        </div>
      ) : null}
      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat
              label="Online AI members"
              value={`${data.profiles.filter((p) => p.online).length} / ${data.settings.maxOnline}`}
            />
            <Stat label="Monthly requests" value={String(data.usage.requests)} />
            <Stat label="Charged + reserved" value={`$${(data.usage.cost / 1000000).toFixed(4)}`} />
            <Stat
              label="Input / output tokens"
              value={`${data.usage.inputTokens} / ${data.usage.outputTokens}`}
            />
            <Stat
              label="Response latency p50"
              value={data.usage.p50 === null ? "No samples" : `${Math.round(data.usage.p50)} ms`}
            />
            <Stat
              label="Response latency p95"
              value={data.usage.p95 === null ? "No samples" : `${Math.round(data.usage.p95)} ms`}
            />
          </div>
          <SettingsForm
            key={data.settings.version}
            value={data.settings}
            save={(v) => mutation.mutate({ action: "settings", settings: v })}
            pending={mutation.isPending}
          />
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Room participation</h2>
            <p className="text-sm text-muted-foreground">
              Enabling a room confirms disclosure that its conversation context may be processed by
              the configured AI provider.
            </p>
            {data.rooms.map((r) => (
              <Toggle
                key={r.id}
                label={r.name}
                checked={r.enabled}
                disabled={mutation.isPending}
                onChange={(enabled) =>
                  mutation.mutate({ action: "room", roomId: r.id, enabled, disclosure: true })
                }
              />
            ))}
          </section>
          <ProfileManager
            profiles={data.profiles}
            save={(profile) => mutation.mutate({ action: "profile", profile })}
            pending={mutation.isPending}
          />
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Activity & errors</h2>
            {data.activity.length ? (
              data.activity.map((a) => (
                <div key={a.id} className="rounded-lg border border-border p-3 text-sm">
                  <strong>{a.status}</strong> ·{" "}
                  {a.latency === null ? "Timing unavailable" : `${a.latency} ms`}
                  {a.error ? ` · ${a.error}` : ""}
                  <p className="text-xs text-muted-foreground">
                    Queue: {a.queueDelayMs == null ? "Unavailable" : `${a.queueDelayMs} ms`} ·
                    Generation:{" "}
                    {a.providerGenerationMs == null
                      ? "Unavailable"
                      : `${a.providerGenerationMs} ms`}{" "}
                    · Delivery: {a.deliveryMs == null ? "Unavailable" : `${a.deliveryMs} ms`}
                  </p>
                  <p className="break-all text-xs text-muted-foreground">{a.id}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                No recorded requests. Latency cannot be claimed without samples.
              </p>
            )}
          </section>
        </>
      ) : query.error ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Prepared profile pool · 50 AI profiles</h2>
          <p className="text-sm text-muted-foreground">
            20 female · 30 male. Illustrative AI identities authored for this pool, not human
            members.
          </p>
          <ProfileCards profiles={AI_ROOM_PROFILES} />
        </section>
      ) : null}
    </>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}
function SettingsForm({
  value,
  save,
  pending,
}: {
  value: RoomSettings;
  save: (v: RoomSettings) => void;
  pending: boolean;
}) {
  const [form, setForm] = useState(value),
    [error, setError] = useState("");
  const numbers: [keyof RoomSettings, string][] = [
    ["maxOnline", "Maximum online (0–30)"],
    ["cooldown", "Response cooldown (seconds)"],
    ["roomLimit", "Per-room requests per minute"],
    ["dailyRequests", "Daily request limit"],
    ["monthlyRequests", "Monthly request limit"],
    ["dailyBudget", "Daily budget (micro-USD)"],
    ["monthlyBudget", "Monthly budget (micro-USD)"],
    ["inputPrice", "Input price (micro-USD / million tokens)"],
    ["outputPrice", "Output price (micro-USD / million tokens)"],
    ["maxTokens", "Maximum output tokens (64–240)"],
  ];
  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = roomSettingsSchema.safeParse(form);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Invalid settings");
          return;
        }
        setError("");
        save(parsed.data);
      }}
    >
      <h2 className="text-lg font-bold">System, provider & limits</h2>
      <div className="flex flex-wrap gap-4">
        <Toggle
          label="Enable AI room members"
          checked={form.enabled}
          onChange={(v) => setForm({ ...form, enabled: v })}
        />
        <Toggle
          label="Welcome new participants"
          checked={form.welcome}
          onChange={(v) => setForm({ ...form, welcome: v })}
        />
        <Toggle
          label="Allow occasional conversation starters"
          checked={form.initiate}
          onChange={(v) => setForm({ ...form, initiate: v })}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Choice
          label="AI provider"
          value={form.provider}
          options={["openai", "anthropic", "scalemax"]}
          onChange={(v) => setForm({ ...form, provider: v as RoomSettings["provider"] })}
        />
        <label className="space-y-2 text-sm">
          Exact verified model
          <Input
            aria-label="Exact verified model"
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
          />
        </label>
        {numbers.map(([key, label]) => (
          <label key={key} className="space-y-2 text-sm">
            {label}
            <Input
              type="number"
              aria-label={label}
              value={String(form[key])}
              onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        No fallback model. Enabling requires authenticated model discovery and nonzero verified
        pricing/budgets. One micro-USD is one millionth of a dollar.
      </p>
      {error ? <p role="alert">{error}</p> : null}
      <Button disabled={pending}>Save AI room settings</Button>
    </form>
  );
}
function ProfileCards({ profiles }: { profiles: readonly RoomProfile[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {profiles.map((p) => (
        <article key={p.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <div
              aria-label={`${p.name} AI avatar`}
              role="img"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-bold text-primary"
            >
              <AiMemberAvatar name={p.name} />
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-bold">{p.name}</h3>
              <p className="text-xs text-primary">
                AI-operated · {p.gender} · {p.personality}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{p.bio}</p>
        </article>
      ))}
    </div>
  );
}
function ProfileManager({
  profiles,
  save,
  pending,
}: {
  profiles: RoomProfile[];
  save: (v: RoomProfile) => void;
  pending: boolean;
}) {
  const [selected, setSelected] = useState(profiles[0]?.id ?? "");
  const profile = profiles.find((p) => p.id === selected);
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Managed AI profiles · {profiles.length}</h2>
      <Choice
        label="Profile to edit"
        value={profile?.name ?? ""}
        options={profiles.map((p) => p.name)}
        onChange={(name) => setSelected(profiles.find((p) => p.name === name)?.id ?? "")}
      />
      {profile ? (
        <ProfileEditor
          key={`${profile.id}:${profile.version}`}
          value={profile}
          save={save}
          pending={pending}
        />
      ) : null}
      <ProfileCards profiles={profiles} />
    </section>
  );
}
function ProfileEditor({
  value,
  save,
  pending,
}: {
  value: RoomProfile;
  save: (v: RoomProfile) => void;
  pending: boolean;
}) {
  const [p, setP] = useState(value),
    [error, setError] = useState("");
  return (
    <form
      className="space-y-3 rounded-xl border border-border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = roomProfileSchema.safeParse(p);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Invalid profile");
          return;
        }
        save(parsed.data);
      }}
    >
      <h3 className="font-bold">Edit {p.name}</h3>
      <Toggle
        label="Profile enabled"
        checked={p.enabled}
        onChange={(v) => setP({ ...p, enabled: v })}
      />
      {(["name", "bio", "interests", "style"] as const).map((k) => (
        <label key={k} className="block space-y-1 text-sm capitalize">
          {k}
          <Textarea
            aria-label={`Profile ${k}`}
            value={p[k]}
            onChange={(e) => setP({ ...p, [k]: e.target.value })}
          />
        </label>
      ))}
      <Choice
        label="Stable personality"
        value={p.personality}
        options={roomPersonalities}
        onChange={(v) => setP({ ...p, personality: v as RoomProfile["personality"] })}
      />
      <Choice
        label="Optional preferred language"
        value={p.language}
        options={["Auto", "Hindi", "English", "Hinglish"]}
        onChange={(v) => setP({ ...p, language: v as RoomProfile["language"] })}
      />
      {error ? <p role="alert">{error}</p> : null}
      <Button disabled={pending}>Save AI profile</Button>
    </form>
  );
}
