import { useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Sparkles, ShieldCheck, Settings2, Feather, Clock, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useSocialIdentity } from "@/lib/social/identity";
import {
  getAiSocial,
  changeAiSocial,
  generateAiSocial,
  testAiSocialProviders,
  runAiSocialSchedules,
} from "@/lib/ai-social/social.functions";
import {
  features,
  providers,
  languages,
  personalities,
  type AiProfile,
  type FeatureConfig,
  type Command,
  type Snapshot,
  type AiDraft,
  type GenerationInput,
  AI_DRAFT_BODY_MAX,
} from "@/lib/ai-social/contracts";
const tabs = [
  "friends",
  "poetry",
  "feed",
  "drafts",
  "settings",
  "profiles",
  "schedules",
  "usage",
] as const;
const titles: Record<string, string> = {
  friends: "AI Friends",
  poetry: "Poetry & Shayari",
  feed: "Feed Creator",
  drafts: "Drafts & Review",
  settings: "Provider & Budget Settings",
  profiles: "Manage AI Friends",
  schedules: "Scheduled Drafts",
  usage: "Usage & Errors",
};
const providerNames: Record<(typeof providers)[number], string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  scalemax: "ScaleMax",
};
const money = (v: number) => `$${(v / 1000000).toFixed(4)}`;
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="Choose an option" />
        </SelectTrigger>
        <SelectContent>
          {options.map((v) => (
            <SelectItem key={v} value={v}>
              {v}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
function Tick({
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
    <label className="flex items-start gap-2 text-sm">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(v === true)}
        aria-label={label}
      />
      <span>{label}</span>
    </label>
  );
}
export function AiSocialWorkspace({ admin = false }: { admin?: boolean }) {
  const identity = useSocialIdentity();
  return (
    <section className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Bot className="size-9 shrink-0 text-primary" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Yaarzo · Clearly AI
          </p>
          <h1 className="text-2xl font-extrabold">AI Social Engine</h1>
          <p className="text-sm text-muted-foreground">
            Creative company. Your consent. Your control.
          </p>
        </div>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link to="/chatroom" search={{}}>
            Back to Yaarzo
          </Link>
        </Button>
        {admin ? (
          <Button variant="outline" asChild>
            <Link to="/ai-social" search={{ tab: "friends" }}>
              Member experience
            </Link>
          </Button>
        ) : null}
      </div>
      {identity.id === undefined ? (
        <p role="status">Checking account…</p>
      ) : !identity.id ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <ShieldCheck className="mb-3 text-primary" />
          <h2 className="font-bold">
            {admin ? "Administrator sign-in required" : "Member sign-in required"}
          </h2>
          <p className="my-3 text-sm text-muted-foreground">
            AI features use your authorized account. Guest conversations are not processed.
          </p>
          <Button asChild>
            <Link to="/chatroom" search={{ account: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : (
        <Workspace
          key={`${identity.id}:${identity.revision}`}
          identity={identity.id}
          admin={admin}
        />
      )}
    </section>
  );
}
function Workspace({ identity, admin }: { identity: string; admin: boolean }) {
  const load = useServerFn(getAiSocial),
    save = useServerFn(changeAiSocial),
    generate = useServerFn(generateAiSocial),
    test = useServerFn(testAiSocialProviders),
    due = useServerFn(runAiSocialSchedules);
  const qc = useQueryClient(),
    navigate = useNavigate();
  const search = useSearch({ strict: false });
  const raw =
    "aiTab" in search && admin ? search["aiTab"] : "tab" in search ? search["tab"] : undefined;
  const tab: string = typeof raw === "string" && tabs.some((t) => t === raw) ? raw : "friends";
  const [persona, setPersona] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const key = ["ai-social", identity, admin, persona];
  const query = useQuery({
    queryKey: key,
    queryFn: () => load({ data: { admin, persona } }),
    retry: false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["ai-social", identity] });
  const change = useMutation({
    mutationFn: (command: Command) => save({ data: command }),
    onSuccess: async () => {
      setNotice("Saved.");
      await refresh();
    },
  });
  const run = useMutation({
    mutationFn: (input: GenerationInput) => generate({ data: input }),
    onSuccess: async (r) => {
      setNotice(
        r.status === "completed"
          ? r.sent
            ? "AI response sent and labeled."
            : "Result saved. Review before sharing."
          : `Request status: ${r.status}. No automatic retry.`,
      );
      await refresh();
    },
  });
  const connection = useMutation({ mutationFn: () => test() });
  const schedule = useMutation({
    mutationFn: () => due(),
    onSuccess: async () => {
      setNotice("Due schedules processed as drafts only.");
      await refresh();
    },
  });
  function open(value: string) {
    if (admin)
      void navigate({
        to: "/admin/$section",
        params: { section: "ai-social" },
        search: { aiTab: value },
      });
    else void navigate({ to: "/ai-social", search: { tab: value } });
  }
  const allowed = admin ? tabs : ["friends", "poetry", "drafts", "usage"];
  const error = query.error ?? change.error ?? run.error ?? schedule.error;
  const data = query.data;
  const providerResults = connection.data ?? [];
  return (
    <>
      <nav aria-label="AI Social Engine sections" className="flex flex-wrap gap-2">
        {allowed.map((t) => (
          <Button key={t} variant={tab === t ? "default" : "outline"} onClick={() => open(t)}>
            {titles[t]}
          </Button>
        ))}
      </nav>
      {error ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm">
          {error instanceof Error ? error.message : "The AI service is unavailable."}
          <Button variant="outline" className="ml-3" onClick={() => void query.refetch()}>
            Reload
          </Button>
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      ) : null}
      {tab === "settings" && admin ? (
        <section
          aria-label="Provider connections"
          className="space-y-4 rounded-xl border border-border bg-card p-4"
        >
          <div className="space-y-2">
            <h2 className="font-bold">Provider connections</h2>
            <p className="text-sm text-muted-foreground">
              Discovery uses server-only credentials and does not depend on AI Social Engine
              records. It never selects or substitutes a model.
            </p>
          </div>
          <Button disabled={connection.isPending} onClick={() => connection.mutate()}>
            <Settings2 className="mr-2 size-4" />
            {connection.isPending ? "Testing connections…" : "Test provider connections"}
          </Button>
          {connection.error ? (
            <p role="alert" className="text-sm text-destructive">
              {connection.error instanceof Error
                ? connection.error.message
                : "Provider discovery failed. No provider was changed."}
            </p>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-3">
            {providers.map((provider) => {
              const result = providerResults.find((p) => p.provider === provider);
              const status = connection.isPending
                ? "Testing"
                : result
                  ? result.connected
                    ? "Connected"
                    : /configuration/i.test(result.detail)
                      ? "Not Configured"
                      : "Failed"
                  : connection.isError
                    ? "Failed"
                    : "Not tested";
              return (
                <article key={provider} className="min-w-0 rounded-xl border border-border p-4">
                  <h3 className="font-semibold">
                    {providerNames[provider]} · {status}
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {result?.detail ??
                      (connection.isPending
                        ? "Checking the server-only key and requesting exact model IDs."
                        : connection.isError
                          ? "Discovery failed for this provider. No model was selected."
                          : "Run a test to check configuration and discover exact model IDs.")}
                  </p>
                  <p className="mt-2 break-words text-xs">
                    Available model IDs: {result?.models.join(", ") || "None verified"}
                  </p>
                  {provider === "scalemax" && result?.candidate ? (
                    <p className="mt-2 break-words text-xs">
                      Configured candidate: {result.candidate} ·{" "}
                      {result.candidateVerified
                        ? "Verified by discovery"
                        : "Not verified; no substitute selected"}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      {query.isPending ? <p role="status">Loading private AI records…</p> : null}
      {data ? (
        <>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="font-semibold">AI master switch: {data.master ? "On" : "Off"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              AI never initiates unsolicited conversations. Feed generation creates drafts, never
              automatic publications.
            </p>
            {admin ? (
              <MasterControl
                key={data.version}
                data={data}
                pending={change.isPending}
                onSave={(command) => change.mutate(command)}
              />
            ) : null}
          </div>
          {tab === "friends" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.profiles.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className="min-w-0 rounded-xl border border-border bg-card p-4 text-left focus-visible:ring-2 focus-visible:ring-ring"
                    aria-pressed={persona === p.id}
                    onClick={() => setPersona(p.id)}
                  >
                    <Bot className="mb-3 text-primary" />
                    <h2 className="font-bold">
                      {p.name} <span className="text-xs text-primary">AI</span>
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {p.personality} · {p.bio}
                    </p>
                  </button>
                ))}
              </div>
              {!data.profiles.length ? (
                <p>No active AI friends. An administrator must create and enable one.</p>
              ) : null}
              {persona ? (
                <>
                  <div
                    aria-label="AI conversation"
                    className="space-y-3 rounded-xl border border-border bg-card p-4"
                  >
                    {data.messages.map((m) => (
                      <p key={m.id} className="whitespace-pre-wrap text-sm">
                        <strong>{m.ai ? "AI friend" : "You"}:</strong> {m.body}
                      </p>
                    ))}
                    {!data.messages.length ? (
                      <p className="text-muted-foreground">
                        Start a conversation. Only this conversation supplies context.
                      </p>
                    ) : null}
                  </div>
                  <Generator
                    feature="friends"
                    data={data}
                    profileId={persona}
                    pending={run.isPending}
                    onGenerate={(v) => run.mutate(v)}
                  />
                </>
              ) : null}
            </>
          ) : null}
          {tab === "poetry" || (tab === "feed" && admin) ? (
            <Generator
              feature={tab}
              data={data}
              profileId={null}
              pending={run.isPending}
              onGenerate={(v) => run.mutate(v)}
            />
          ) : null}
          {tab === "drafts" ? (
            <div className="space-y-4">
              {data.drafts.map((d) => (
                <Draft
                  key={`${d.id}:${d.version}:${d.status}`}
                  draft={d}
                  admin={admin}
                  pending={change.isPending}
                  onSave={(c) => change.mutate(c)}
                />
              ))}
              {!data.drafts.length ? <p>No saved AI drafts yet.</p> : null}
            </div>
          ) : null}
          {tab === "settings" && admin ? (
            <>
              <p className="text-sm text-muted-foreground">
                Keys are server-only. AI uses the existing message-rate policy with separate feature
                buckets. Prices below are manually verified USD per million tokens. Discovery does
                not certify pricing or generation.
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                {data.configs.map((c) => (
                  <ConfigForm
                    key={`${c.feature}:${c.version}`}
                    config={c}
                    pending={change.isPending}
                    onSave={(config) => change.mutate({ action: "config", config })}
                  />
                ))}
              </div>
              <p className="text-sm">
                SEO configuration is explicit and separate; existing seven-agent review gates are
                unchanged.
              </p>
            </>
          ) : null}
          {tab === "profiles" && admin ? (
            <>
              <ProfileForm
                pending={change.isPending}
                onSave={(profile) => change.mutate({ action: "profile", profile })}
              />
              {data.profiles.map((p) => (
                <ProfileForm
                  key={`${p.id}:${p.version}`}
                  profile={p}
                  pending={change.isPending}
                  onSave={(profile) => change.mutate({ action: "profile", profile })}
                />
              ))}
            </>
          ) : null}
          {tab === "schedules" && admin ? (
            <>
              <Button
                disabled={schedule.isPending || !data.master}
                onClick={() => schedule.mutate()}
              >
                <Clock className="mr-2 size-4" />
                Run due schedules now
              </Button>
              <p className="text-sm text-muted-foreground">
                At most one due draft per request. No schedule publishes content. External scheduler
                activation remains separate.
              </p>
              <ScheduleForm pending={change.isPending} onSave={(c) => change.mutate(c)} />
              {data.schedules.map((s) => (
                <ScheduleForm
                  key={`${s.id}:${s.version}`}
                  initial={s}
                  pending={change.isPending}
                  onSave={(c) => change.mutate(c)}
                />
              ))}
            </>
          ) : null}
          {tab === "usage" && admin ? (
            <div className="space-y-2">
              {data.errors.map((e) => (
                <p key={e.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                  {e.feature} · {e.status} · {e.code} · {e.createdAt}
                </p>
              ))}
            </div>
          ) : null}
          {tab === "usage" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.usage.map((u) => (
                <article key={u.feature} className="rounded-xl border border-border bg-card p-4">
                  <BarChart3 className="text-primary" />
                  <h2 className="font-bold">{u.feature} · this month</h2>
                  <p>
                    {u.requests} requests · {u.failures} failed or uncertain
                  </p>
                  <p>
                    {u.inputTokens} input · {u.outputTokens} output tokens reported
                  </p>
                  <p>Accounted cost: {money(u.cost)}</p>
                  <p className="text-xs text-muted-foreground">
                    Unknown usage retains a conservative reservation; tokens are not invented.
                  </p>
                </article>
              ))}
              {!data.usage.length ? <p>No AI usage recorded this month.</p> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
function Generator({
  feature,
  data,
  profileId,
  pending,
  onGenerate,
}: {
  feature: "friends" | "poetry" | "feed";
  data: Snapshot;
  profileId: string | null;
  pending: boolean;
  onGenerate: (v: GenerationInput) => void;
}) {
  const [prompt, setPrompt] = useState(""),
    [language, setLanguage] = useState<GenerationInput["language"]>("English"),
    [tone, setTone] = useState(feature === "poetry" ? "Friendship" : "Friendly"),
    [category, setCategory] = useState(
      feature === "poetry" ? "Short poetry" : "Community discussion",
    ),
    [variations, setVariations] = useState("1"),
    [consent, setConsent] = useState(false);
  const request = useRef<{ signature: string; id: string } | null>(null);
  const signature = JSON.stringify([
    feature,
    prompt,
    language,
    tone,
    category,
    variations,
    profileId,
    feature === "friends" ? data.messages.at(-1)?.id : null,
  ]);
  if (request.current?.signature !== signature)
    request.current = { signature, id: crypto.randomUUID() };
  const configured = data.configs.find((c) => c.feature === feature);
  const enabled = data.master && configured?.enabled === true;
  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending && consent && enabled)
          onGenerate({
            feature,
            prompt,
            language,
            tone,
            category,
            variations: Number(variations),
            requestId: request.current!.id,
            consent: true,
            profileId,
            conversationId: null,
            sourceId: null,
          });
      }}
    >
      <h2 className="flex items-center gap-2 font-bold">
        {feature === "poetry" ? (
          <Feather className="text-primary" />
        ) : (
          <Sparkles className="text-primary" />
        )}
        {feature === "friends" ? "Talk to your AI friend" : titles[feature]}
      </h2>
      <Label htmlFor={`prompt-${feature}`}>Topic or message</Label>
      <Textarea
        id={`prompt-${feature}`}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        maxLength={1200}
        required
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice
          label="Language"
          value={language}
          options={languages}
          onChange={(v) => setLanguage(v as GenerationInput["language"])}
        />
        <Choice
          label="Tone"
          value={tone}
          options={
            feature === "poetry"
              ? ["Romantic", "Sad", "Friendship", "Motivational", "Emotional", "Funny"]
              : personalities
          }
          onChange={setTone}
        />
        {feature !== "friends" ? (
          <>
            <Choice
              label="Content type"
              value={category}
              options={
                feature === "poetry"
                  ? ["Two-line Shayari", "Short poetry", "Long poetry", "Personalized message"]
                  : [
                      "Motivational",
                      "Joke",
                      "Quote",
                      "Question",
                      "Poll",
                      "Community discussion",
                      "Verified facts",
                    ]
              }
              onChange={setCategory}
            />
            <Choice
              label="Variations"
              value={variations}
              options={["1", "2", "3"]}
              onChange={setVariations}
            />
          </>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Provider: {configured?.provider ?? "Not configured"} · {configured?.model ?? "No model"}
      </p>
      <Tick
        label="I consent to sending this input and authorized conversation context to the configured AI provider."
        checked={consent}
        onChange={setConsent}
      />
      <p className="text-xs text-muted-foreground">
        {!enabled
          ? "An administrator must enable this feature and verify its provider and budget."
          : "AI-generated content may be inaccurate. Review before sharing."}
      </p>
      <Button disabled={!enabled || !consent || pending || !prompt.trim()} type="submit">
        {pending ? "Generating…" : feature === "friends" ? "Send to AI friend" : "Generate draft"}
      </Button>
    </form>
  );
}
function Draft({
  draft,
  admin,
  pending,
  onSave,
}: {
  draft: AiDraft;
  admin: boolean;
  pending: boolean;
  onSave: (c: Command) => void;
}) {
  const [body, setBody] = useState(draft.body),
    [copied, setCopied] = useState("");
  const act = (operation: "edit" | "submit" | "approve" | "reject" | "publish") =>
    onSave({ action: "draft", id: draft.id, version: draft.version, operation, body });
  return (
    <article className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-bold">
        AI-generated {draft.feature} · {draft.status} · v{draft.version}
      </h2>
      <Textarea
        aria-label="AI draft text"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={AI_DRAFT_BODY_MAX}
        disabled={draft.status === "published"}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => {
            void navigator.clipboard
              .writeText(body)
              .then(() => setCopied("Copied."))
              .catch(() => setCopied("Copy unavailable. Select the text to copy."));
          }}
        >
          Copy
        </Button>
        <Button
          disabled={pending || draft.status === "published" || body === draft.body}
          onClick={() => act("edit")}
        >
          Save changes
        </Button>
        {["draft", "rejected"].includes(draft.status) ? (
          <Button disabled={pending || body !== draft.body} onClick={() => act("submit")}>
            Request review
          </Button>
        ) : null}
        {admin && draft.status === "review" ? (
          <>
            <Button disabled={pending || body !== draft.body} onClick={() => act("approve")}>
              Approve exact version
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => act("reject")}>
              Reject
            </Button>
          </>
        ) : null}
        {admin && draft.status === "approved" ? (
          <Button disabled={pending || body !== draft.body} onClick={() => act("publish")}>
            Share approved draft to feed
          </Button>
        ) : null}
      </div>
      {copied ? <p role="status">{copied}</p> : null}
    </article>
  );
}
function ConfigForm({
  config,
  pending,
  onSave,
}: {
  config: FeatureConfig;
  pending: boolean;
  onSave: (c: FeatureConfig) => void;
}) {
  const [value, setValue] = useState(config);
  const number = (
    field:
      | "inputPrice"
      | "outputPrice"
      | "dailyBudget"
      | "monthlyBudget"
      | "userDailyLimit"
      | "maxTokens",
    label: string,
    dollars: boolean,
  ) => (
    <div key={field} className="space-y-2">
      <Label htmlFor={`${config.feature}-${field}`}>{label}</Label>
      <Input
        id={`${config.feature}-${field}`}
        type="number"
        min="0"
        step={dollars ? "0.000001" : "1"}
        required
        value={dollars ? value[field] / 1000000 : value[field]}
        onChange={(e) =>
          setValue({
            ...value,
            [field]: Math.round(Number(e.target.value) * (dollars ? 1000000 : 1)),
          })
        }
      />
    </div>
  );
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
    >
      <h2 className="font-bold">{config.feature}</h2>
      <Tick
        label={`Enable ${config.feature}`}
        checked={value.enabled}
        onChange={(enabled) => setValue({ ...value, enabled })}
      />
      <Choice
        label={`${config.feature} provider`}
        value={value.provider}
        options={providers}
        onChange={(provider) =>
          setValue({ ...value, provider: provider as FeatureConfig["provider"] })
        }
      />
      <Label htmlFor={`${config.feature}-model`}>Exact model ID</Label>
      <Input
        id={`${config.feature}-model`}
        value={value.model}
        onChange={(e) => setValue({ ...value, model: e.target.value })}
        required
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {number("inputPrice", "Input USD / million tokens", true)}
        {number("outputPrice", "Output USD / million tokens", true)}
        {number("dailyBudget", "Daily budget USD", true)}
        {number("monthlyBudget", "Monthly budget USD", true)}
        {number("userDailyLimit", "Requests per user per day", false)}
        {number("maxTokens", "Maximum output tokens (64–1500)", false)}
      </div>
      <Button disabled={pending}>Save {config.feature} settings</Button>
    </form>
  );
}
function ProfileForm({
  profile,
  pending,
  onSave,
}: {
  profile?: AiProfile;
  pending: boolean;
  onSave: (p: AiProfile) => void;
}) {
  const [value, setValue] = useState<AiProfile>(
    profile ?? {
      id: crypto.randomUUID(),
      name: "",
      bio: "",
      personality: "Friendly",
      instructions: "",
      enabled: false,
      version: 0,
    },
  );
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
    >
      <h2 className="font-bold">{profile ? `Edit ${profile.name} · AI` : "Create AI friend"}</h2>
      <Input
        aria-label="AI friend name"
        placeholder="AI friend name"
        value={value.name}
        onChange={(e) => setValue({ ...value, name: e.target.value })}
        minLength={2}
        maxLength={40}
        required
      />
      <Textarea
        aria-label="AI friend biography"
        placeholder="Biography"
        value={value.bio}
        onChange={(e) => setValue({ ...value, bio: e.target.value })}
        maxLength={500}
      />
      <Choice
        label="Personality"
        value={value.personality}
        options={personalities}
        onChange={(v) => setValue({ ...value, personality: v as AiProfile["personality"] })}
      />
      <Textarea
        aria-label="Personality instructions"
        placeholder="Personality guidance (cannot override safety rules)"
        value={value.instructions}
        onChange={(e) => setValue({ ...value, instructions: e.target.value })}
        maxLength={1000}
      />
      <Tick
        label="Active AI friend"
        checked={value.enabled}
        onChange={(enabled) => setValue({ ...value, enabled })}
      />
      <Button disabled={pending}>Save AI friend</Button>
    </form>
  );
}
function ScheduleForm({
  initial,
  pending,
  onSave,
}: {
  initial?: Snapshot["schedules"][number];
  pending: boolean;
  onSave: (c: Command) => void;
}) {
  const [value, setValue] = useState(
    initial ?? {
      id: crypto.randomUUID(),
      prompt: "",
      language: "English" as GenerationInput["language"],
      intervalHours: 24,
      enabled: false,
      version: 0,
      nextAt: "",
    },
  );
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          action: "schedule",
          id: value.id,
          prompt: value.prompt,
          language: value.language,
          intervalHours: value.intervalHours,
          enabled: value.enabled,
          version: value.version,
        });
      }}
    >
      <h2 className="font-bold">{initial ? "Edit draft schedule" : "Create draft schedule"}</h2>
      <Textarea
        aria-label="Scheduled topic"
        value={value.prompt}
        onChange={(e) => setValue({ ...value, prompt: e.target.value })}
        maxLength={1200}
        required
      />
      <Choice
        label="Schedule language"
        value={value.language}
        options={languages}
        onChange={(v) => setValue({ ...value, language: v as GenerationInput["language"] })}
      />
      <Label>Interval hours (1–720)</Label>
      <Input
        aria-label="Schedule interval hours"
        type="number"
        min={1}
        max={720}
        value={value.intervalHours}
        onChange={(e) => setValue({ ...value, intervalHours: Number(e.target.value) })}
      />
      <Tick
        label="Enable draft schedule"
        checked={value.enabled}
        onChange={(enabled) => setValue({ ...value, enabled })}
      />
      <p className="text-xs text-muted-foreground">Next due: {value.nextAt || "After saving"}</p>
      <Button disabled={pending}>Save draft schedule</Button>
    </form>
  );
}

function MasterControl({
  data,
  pending,
  onSave,
}: {
  data: Snapshot;
  pending: boolean;
  onSave: (c: Command) => void;
}) {
  const [daily, setDaily] = useState(data.globalDailyBudget / 1000000),
    [monthly, setMonthly] = useState(data.globalMonthlyBudget / 1000000);
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          action: "master",
          enabled: data.master,
          version: data.version,
          dailyBudget: Math.round(daily * 1000000),
          monthlyBudget: Math.round(monthly * 1000000),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="global-daily">Global daily budget USD</Label>
          <Input
            id="global-daily"
            type="number"
            min="0"
            step="0.000001"
            value={daily}
            onChange={(e) => setDaily(Number(e.target.value))}
          />
        </div>
        <div>
          <Label htmlFor="global-monthly">Global monthly budget USD</Label>
          <Input
            id="global-monthly"
            type="number"
            min="0"
            step="0.000001"
            value={monthly}
            onChange={(e) => setMonthly(Number(e.target.value))}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending}>Save global budgets</Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onSave({ action: "master", enabled: !data.master, version: data.version })}
        >
          {data.master ? "Disable AI" : "Enable AI"}
        </Button>
      </div>
    </form>
  );
}
