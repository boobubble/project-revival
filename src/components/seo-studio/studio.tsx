import { SkillLibrary } from "./skill-library";
import { ArticleGenerator, ArticleProviderSettings } from "./article-generator";
import { runModelLabel } from "@/lib/seo-studio/article";
import { StudioConnection } from "./connection";
import { StudioCmsStatus } from "./cms-status";
import { useState, type ReactNode } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Download,
  Shield,
  Sparkles,
  Search,
  Layers,
  CheckCircle2,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useSocialIdentity } from "@/lib/social/identity";
import { getStudio, saveStudio, runStudioAgent } from "@/lib/seo-studio/studio.functions";
import {
  AGENTS,
  MARKETS,
  PRIORITIES,
  RECORD_KINDS,
  GOVERNANCE_VERSION,
} from "@/lib/seo-studio/governance";
import {
  commandInput,
  campaignInput,
  taskInput,
  type StudioSnapshot,
  type StudioTask,
} from "@/lib/seo-studio/schemas";
import { siteKit, csv, downloadStudio, operatingDocument } from "@/lib/seo-studio/export";
import { cn } from "@/lib/utils";
import type { z } from "zod";
const sections = [
  "Article Generator",
  "AI Provider Settings",
  "Dashboard",
  "Skill Library",
  "Site Plans",
  "Campaigns",
  "Agent Runs",
  "Keyword Research",
  "Competitor Intelligence",
  "URL Architecture",
  "Content Strategy",
  "Content Writer",
  "Technical Audits",
  "Approval and Reviews",
  "Site Kit",
  "Shared Registers",
  "Department Settings",
];
const route = getRouteApi("/admin/$section");
type Command = z.infer<typeof commandInput>;
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
function Choice({
  label,
  value,
  values,
  labels,
  onChange,
}: {
  label: string;
  value: string;
  values: readonly string[];
  labels?: Record<string, string>;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {values.map((v) => (
            <SelectItem value={v} key={v}>
              {labels?.[v] ?? v}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="premium-panel rounded-xl border bg-card p-5">
      <h2 className="mb-4 font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
export function SeoStudio() {
  const identity = useSocialIdentity();
  const search = route.useSearch();
  const tab = sections.includes(search.studioTab ?? "")
    ? (search.studioTab ?? "Article Generator")
    : "Article Generator";
  const primarySections = ["Article Generator", "AI Provider Settings", "Skill Library", "Campaigns", "Approval and Reviews"];
  const sectionLinks = (items: string[]) => items.map((s) => (
    <Link key={s} to="/admin/$section" params={{ section: "seo-studio" }} search={{ ...search, studioTab: s, studioPage: 0 }} aria-current={s === tab ? "page" : undefined}
      className={cn("rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-accent", s === tab && "border-primary bg-primary/10 text-primary")}>
      {s}
    </Link>
  ));
  return (
    <div className="space-y-6" data-testid="seo-studio">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Yaarzo · Seven-agent department
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold">SEO Studio</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Evidence first. Shared ownership. Human approval.
          </p>
        </div>
        <Button
          variant="outline"
          className="h-auto min-h-9 max-w-full whitespace-normal"
          onClick={() =>
            downloadStudio(operatingDocument(), "yaarzo-department-operating-framework.md")
          }
        >
          <Download className="size-4" />
          Operating framework
        </Button>
      </header>
      <nav aria-label="SEO Studio sections" className="flex flex-wrap gap-2">
        {sectionLinks(primarySections)}
      </nav>
      <details open={!primarySections.includes(tab)} className="rounded-xl border p-3">
        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Advanced SEO department</summary>
        <nav aria-label="Advanced SEO Studio sections" className="mt-3 flex flex-wrap gap-2">{sectionLinks(sections.filter((s) => !primarySections.includes(s)))}</nav>
      </details>
      {identity.id === undefined ? (
        <p role="status">Checking account…</p>
      ) : !identity.id ? (
        <Panel title="Administrator sign-in required">
          <Shield className="mb-3 text-primary" />
          <p className="text-sm text-muted-foreground">
            Campaigns, research and decisions are private. Sign in with a platform administrator
            account.
          </p>
          <Button asChild className="mt-4">
            <Link to="/chatroom" search={{ account: "signin" }}>
              Open my account
            </Link>
          </Button>
        </Panel>
      ) : tab === "Skill Library" ? (
        <SkillLibrary key={`${identity.id}:${identity.revision}`} identity={identity.id} />
      ) : tab === "Article Generator" ? (
        <ArticleGenerator key={`${identity.id}:${identity.revision}`} identity={identity.id} />
      ) : tab === "AI Provider Settings" ? (
        <ArticleProviderSettings key={`${identity.id}:${identity.revision}`} identity={identity.id} />
      ) : (
        <StudioWorkspace
          key={`${identity.id}:${identity.revision}`}
          identity={identity.id}
          revision={identity.revision}
          tab={tab}
        />
      )}
    </div>
  );
}
function StudioWorkspace({
  identity,
  revision,
  tab,
}: {
  identity: string;
  revision: number;
  tab: string;
}) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const page = Math.min(10000, Math.max(0, Math.trunc(search.studioPage ?? 0)));
  const campaign = /^[0-9a-f-]{36}$/i.test(search.campaign ?? "")
    ? (search.campaign ?? null)
    : null;
  const load = useServerFn(getStudio);
  const save = useServerFn(saveStudio);
  const run = useServerFn(runStudioAgent);
  const qc = useQueryClient();
  const key = ["seo-studio", identity, revision];
  const query = useQuery({
    queryKey: [...key, campaign, page],
    queryFn: () => load({ data: { campaign, page } }),
    retry: false,
  });
  const [message, setMessage] = useState("");
  const mutation = useMutation({
    mutationFn: async (c: Command) => save({ data: commandInput.parse(c) }),
    onSuccess: async () => {
      setMessage("Saved. History and approvals remain intact.");
      await qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => setMessage(e instanceof Error ? e.message : "Could not save."),
  });
  const execution = useMutation({
    mutationFn: (t: StudioTask) =>
      run({ data: { task_id: t.id, version: t.version, run_id: crypto.randomUUID() } }),
    onSuccess: async () => {
      setMessage("Specialist deliverable saved for review, not approved or published.");
      await qc.invalidateQueries({ queryKey: key });
    },
    onError: async (e) => {
      setMessage(e instanceof Error ? e.message : "Run could not finish.");
      await qc.invalidateQueries({ queryKey: key });
    },
  });
  const submit = (c: Command) => {
    setMessage("");
    mutation.mutate(c);
  };
  if (query.isPending) return <p role="status">Loading private Studio records…</p>;
  if (query.isError)
    return (
      <Panel title="SEO Studio access unavailable">
        <p role="alert">
          {query.error instanceof Error && query.error.message.includes("Administrator")
            ? "Administrator access is required."
            : "Studio could not load. Your saved records are unchanged."}
        </p>
        <Button className="mt-4" onClick={() => query.refetch()} variant="outline">
          Try again
        </Button>
      </Panel>
    );
  const data = query.data;
  const selected = data.campaigns.find((c) => c.id === campaign);
  const busy = mutation.isPending || execution.isPending;
  return (
    <div className="space-y-5">
      <StudioConnection identity={identity} />
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <Choice
            label="Active campaign"
            value={campaign ?? "none"}
            values={[
              "none",
              ...(campaign && !data.campaigns.some((c) => c.id === campaign) ? [campaign] : []),
              ...data.campaigns.slice(0, 50).map((c) => c.id),
            ]}
            labels={{
              none: "Choose a campaign",
              ...Object.fromEntries(data.campaigns.map((c) => [c.id, c.name])),
            }}
            onChange={(v) =>
              navigate({
                search: { ...search, campaign: v === "none" ? undefined : v, studioPage: 0 },
              })
            }
          />
          {selected && (
            <p className="mt-2 text-sm text-primary">
              {selected.name} · {MARKETS[selected.country]} · {selected.language}
            </p>
          )}
        </div>
        <span className="rounded-full border px-3 py-2 text-xs text-muted-foreground">
          Execution {data.settings.execution_enabled ? "enabled" : "off"}
        </span>
      </div>
      {message && (
        <p role="status" className="rounded-lg border bg-accent p-3 text-sm">
          {message}
        </p>
      )}
      {execution.isPending && (
        <p role="status" className="text-primary">
          Specialist is working. Inputs and run history are saved; do not start another run.
        </p>
      )}
      {tab === "Dashboard" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Active campaigns", data.counts.campaigns, Layers],
              ["Agent runs", data.counts.runs, Bot],
              ["Completed tasks", data.counts.completed, CheckCircle2],
              ["Pending review", data.counts.review, Activity],
            ].map(([label, count, Icon]) => {
              const I = Icon as typeof Layers;
              return (
                <div className="premium-panel rounded-xl border bg-card p-5" key={String(label)}>
                  <I className="mb-4 size-5 text-primary" />
                  <p className="text-3xl font-bold">{String(count)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{String(label)}</p>
                </div>
              );
            })}
          </div>
          <Panel title="Department pipeline">
            <p className="text-sm text-muted-foreground">
              Director → Research & intelligence → Architecture → Strategy → Writer → Independent
              audit → Director decision → Verified completion. CMS publication stays separate.
            </p>
            <Button
              className="mt-4"
              variant="outline"
              disabled={busy || !campaign}
              onClick={() =>
                campaign && submit({ action: "pipeline", data: { campaign_id: campaign } })
              }
            >
              Assign seven-agent pipeline
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Creates linked assignments only. No AI run, audit or publication starts automatically.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {AGENTS.map((a) => (
                <div key={a.id} className="rounded-lg border p-3">
                  <p className="font-semibold">
                    <span className="mr-2 text-primary">{String(a.id).padStart(2, "0")}</span>
                    {a.name}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{a.owns}</p>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}
      {tab === "Campaigns" && (
        <>
          <CampaignForm busy={busy} submit={submit} />
          <Panel title="Campaign register">
            {data.campaigns.slice(0, 50).map((c) => (
              <div key={c.id} className="border-b py-3">
                <Button
                  variant="link"
                  onClick={() => navigate({ search: { ...search, campaign: c.id, studioPage: 0 } })}
                >
                  {c.name}
                </Button>
                <p className="text-sm">{c.objective}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {MARKETS[c.country]} · {c.language} · {c.priority} · {c.status}
                </p>
                <CampaignStatus campaign={c.id} status={c.status} busy={busy} submit={submit} />
              </div>
            ))}
            {!data.campaigns.length && (
              <p>No campaigns yet. Create a campaign with a clear market and objective.</p>
            )}
          </Panel>
        </>
      )}
      {tab === "Department Settings" && <SettingsForm data={data} busy={busy} submit={submit} />}
      {!campaign &&
        !["Dashboard", "Campaigns", "Department Settings", "Skill Library"].includes(tab) && (
          <Panel title="Choose a campaign">
            <p className="text-sm text-muted-foreground">
              Create or select a campaign to manage assignments and shared evidence.
            </p>
          </Panel>
        )}
      {campaign && ["Agent Runs", "Content Writer", "Approval and Reviews"].includes(tab) && (
        <>
          <TaskForm campaign={campaign} tasks={data.tasks} busy={busy} submit={submit} />
          <Panel
            title={
              tab === "Approval and Reviews"
                ? "Review exact task versions"
                : "Assignments and deliverables"
            }
          >
            {data.tasks
              .slice(0, 50)
              .filter((t) => tab !== "Content Writer" || t.agent === 7)
              .map((t) => (
                <TaskCard
                  key={`${t.id}:${t.version}`}
                  task={t}
                  data={data}
                  busy={busy}
                  submit={submit}
                  execute={() => execution.mutate(t)}
                />
              ))}
            {!data.tasks.length && (
              <p className="text-sm text-muted-foreground">
                No assignments yet. Add an objective, specialist, dependencies and acceptance
                criteria.
              </p>
            )}
          </Panel>
          <Panel title="Execution history">
            <p className="mb-3 text-sm text-muted-foreground">
              Research Runs · Agent Execution History · Research Evidence. Each saved output
              includes its sources, research date, provider, versions and failure history.
            </p>
            {data.runs.slice(0, 50).map((r) => (
              <details className="border-b py-3" key={r.id}>
                <summary className="cursor-pointer text-sm">
                  Agent {r.agent} · {r.status} · {r.created_at} · {r.id}
                </summary>
                <p className="mt-2 text-xs text-muted-foreground">
                  {runModelLabel(r.output, r.model)} · task v{r.task_version} · {r.error}
                </p>
                <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">
                  {r.inputs}
                  {"\n"}
                  {r.output}
                </pre>
              </details>
            ))}
            {!data.runs.length && (
              <p className="text-sm text-muted-foreground">
                No agent runs. Runs begin only from an explicit administrator action.
              </p>
            )}
          </Panel>
          <Panel title="Decision and review log">
            {data.decisions.slice(0, 50).map((d) => (
              <div className="border-b py-3 text-sm" key={d.id}>
                <p>
                  {d.decision} · reviewer {d.reviewer_agent} · task v{d.task_version}
                </p>
                <p className="text-muted-foreground">{d.reason}</p>
                <p className="text-xs">
                  Acceptance verification: {d.verification || "Not recorded"}
                </p>
              </div>
            ))}
          </Panel>
        </>
      )}
      {campaign &&
        [
          "Site Plans",
          "Keyword Research",
          "Competitor Intelligence",
          "URL Architecture",
          "Content Strategy",
          "Technical Audits",
          "Shared Registers",
        ].includes(tab) && (
          <Records
            key={tab}
            tab={tab}
            campaign={campaign}
            data={data}
            busy={busy}
            submit={submit}
          />
        )}
      {tab === "Site Kit" && campaign && (
        <Panel title="Final Site Kit and reports">
          <p className="mb-4 text-sm text-muted-foreground">
            Current campaign/page export, up to 50 items of each type. Drafts and unverified
            findings remain labelled. Navigate each page to export older history.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() =>
                downloadStudio(
                  siteKit({ ...data, campaigns: data.campaigns.filter((c) => c.id === campaign) }),
                  "yaarzo-site-kit.md",
                )
              }
            >
              <Download />
              Download Site Kit
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() =>
                submit({
                  action: "record",
                  data: {
                    campaign_id: campaign,
                    kind: "site_kit",
                    registry_key: "site-kit",
                    body: {
                      report: siteKit({
                        ...data,
                        campaigns: data.campaigns.filter((c) => c.id === campaign),
                      }),
                      scope: "current page; up to 50 per list",
                      classification: "Unverified assumption",
                    },
                    reason: "Saved consolidated report; no publication implied",
                  },
                })
              }
            >
              Save Site Kit revision
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadStudio(
                  JSON.stringify(data, null, 2),
                  "yaarzo-studio-page.json",
                  "application/json",
                )
              }
            >
              Export page JSON
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadStudio(
                  csv(
                    data.tasks.slice(0, 50).map((t) => ({
                      id: t.id,
                      objective: t.objective,
                      agent: t.agent,
                      status: t.status,
                      version: t.version,
                    })),
                  ),
                  "yaarzo-task-report.csv",
                  "text/csv;charset=utf-8",
                )
              }
            >
              Task report CSV
            </Button>
          </div>
          <pre className="mt-5 max-h-96 overflow-auto whitespace-pre-wrap text-xs">
            {siteKit({ ...data, campaigns: data.campaigns.filter((c) => c.id === campaign) })}
          </pre>
        </Panel>
      )}
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="outline"
          disabled={page === 0}
          onClick={() => navigate({ search: { ...search, studioPage: page - 1 } })}
        >
          Previous page
        </Button>
        <p className="text-xs text-muted-foreground">Page {page + 1} · up to 50 items per list</p>
        <Button
          variant="outline"
          disabled={!Object.values(data).some((v) => Array.isArray(v) && v.length > 50)}
          onClick={() => navigate({ search: { ...search, studioPage: page + 1 } })}
        >
          Next page
        </Button>
      </div>
    </div>
  );
}
function CampaignForm({ busy, submit }: { busy: boolean; submit: (c: Command) => void }) {
  const [country, setCountry] = useState("IN"),
    [priority, setPriority] = useState("P2"),
    [error, setError] = useState("");
  return (
    <Panel title="Create campaign">
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const parsed = campaignInput.safeParse({
            name: f.get("name"),
            objective: f.get("objective"),
            country,
            language: f.get("language"),
            priority,
          });
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Check your fields.");
            return;
          }
          setError("");
          submit({ action: "campaign", data: parsed.data });
        }}
      >
        <Field label="Campaign name">
          <Input aria-label="Campaign name" name="name" required maxLength={160} />
        </Field>
        <Field label="Language">
          <Input
            aria-label="Language"
            name="language"
            defaultValue="English"
            required
            maxLength={40}
          />
        </Field>
        <Choice
          label="Country"
          value={country}
          values={Object.keys(MARKETS)}
          onChange={setCountry}
        />
        <Choice label="Priority" value={priority} values={PRIORITIES} onChange={setPriority} />
        <div className="md:col-span-2">
          <Field label="Campaign objective">
            <Textarea aria-label="Campaign objective" name="objective" required maxLength={8000} />
          </Field>
        </div>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} type="submit">
          Create campaign
        </Button>
      </form>
    </Panel>
  );
}
function TaskForm({
  campaign,
  tasks,
  busy,
  submit,
}: {
  campaign: string;
  tasks: StudioTask[];
  busy: boolean;
  submit: (c: Command) => void;
}) {
  const [agent, setAgent] = useState("2"),
    [priority, setPriority] = useState("P2"),
    [deps, setDeps] = useState<string[]>([]),
    [error, setError] = useState("");
  return (
    <Panel title="Assign specialist">
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const p = taskInput.safeParse({
            campaign_id: campaign,
            objective: f.get("objective"),
            agent: Number(agent),
            priority,
            evidence: f.get("evidence"),
            expected_deliverable: f.get("expected"),
            acceptance_criteria: f.get("acceptance"),
            dependencies: deps,
          });
          if (!p.success) {
            setError(p.error.issues[0]?.message ?? "Check assignment.");
            return;
          }
          setError("");
          submit({ action: "task", data: p.data });
        }}
      >
        <Choice
          label="Specialist number"
          value={agent}
          values={AGENTS.map((a) => String(a.id))}
          onChange={setAgent}
        />
        <Choice label="Task priority" value={priority} values={PRIORITIES} onChange={setPriority} />
        <p className="text-sm text-primary md:col-span-2">
          {AGENTS.find((a) => String(a.id) === agent)?.name}
        </p>
        {[
          ["Task objective", "objective"],
          ["Inputs and dated evidence", "evidence"],
          ["Expected deliverable", "expected"],
          ["Acceptance criteria", "acceptance"],
        ].map(([label, name]) => (
          <Field key={name} label={label ?? ""}>
            <Textarea
              aria-label={label}
              name={name}
              required={name !== "evidence"}
              maxLength={name === "evidence" ? 20000 : 8000}
            />
          </Field>
        ))}
        <div className="md:col-span-2">
          <p className="mb-2 text-xs font-semibold">
            Dependencies (must complete before execution/approval)
          </p>
          {tasks.slice(0, 50).map((t) => (
            <label key={t.id} className="mr-4 inline-flex items-center gap-2 text-xs">
              <Checkbox
                checked={deps.includes(t.id)}
                onCheckedChange={(v) =>
                  setDeps(v ? [...deps, t.id] : deps.filter((x) => x !== t.id))
                }
              />
              {t.objective}
            </label>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>
          Assign task
        </Button>
      </form>
    </Panel>
  );
}
function TaskCard({
  task: t,
  data,
  busy,
  submit,
  execute,
}: {
  task: StudioTask;
  data: StudioSnapshot;
  busy: boolean;
  submit: (c: Command) => void;
  execute: () => void;
}) {
  const [handoffTitle, setHandoffTitle] = useState(""),
    [slug, setSlug] = useState(""),
    [language, setLanguage] = useState("en"),
    [contentType, setContentType] = useState("blog_post");
  const [text, setText] = useState(t.deliverable),
    [decision, setDecision] = useState("Reviewed"),
    [reviewer, setReviewer] = useState("1"),
    [reason, setReason] = useState(""),
    [verification, setVerification] = useState(""),
    [evidenceChecks, setEvidenceChecks] = useState("");
  const active = data.runs.some(
    (r) => r.task_id === t.id && (r.status === "running" || r.status === "unknown"),
  );
  return (
    <article className="mb-4 space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-semibold">{t.objective}</h3>
        <span className="text-xs text-primary">
          {t.status} · v{t.version}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t.id} · Agent {t.agent}: {AGENTS.find((a) => a.id === t.agent)?.name} · {t.priority}
      </p>
      <p className="text-xs">Acceptance: {t.acceptance_criteria}</p>
      <details>
        <summary className="cursor-pointer text-xs">Inputs and handoff requirements</summary>
        <p className="mt-2 whitespace-pre-wrap text-xs">
          {t.evidence || "Evidence not supplied."}
          {"\n"}Expected: {t.expected_deliverable}
          {"\n"}Dependencies: {t.dependencies.join(", ") || "None"}
        </p>
      </details>
      <Button
        variant="outline"
        disabled={
          busy ||
          !data.settings.execution_enabled ||
          active ||
          !["Assigned", "In Progress", "Needs Revision", "Revision Required"].includes(t.status)
        }
        onClick={execute}
      >
        <Sparkles className="size-4" />
        Run specialist
      </Button>
      {active && (
        <p className="text-xs text-alert">
          An active or unknown run exists. Inspect its history and AI logs before any new execution.
        </p>
      )}
      <Field label={`Deliverable ${t.id}`}>
        <Textarea
          aria-label={`Deliverable ${t.id}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60000}
          rows={6}
        />
      </Field>
      <Button
        disabled={busy || active || !text.trim() || text === t.deliverable}
        onClick={() =>
          submit({
            action: "deliverable",
            data: { task_id: t.id, version: t.version, deliverable: text },
          })
        }
      >
        Save deliverable for review
      </Button>
      <div className="grid gap-3 md:grid-cols-2">
        <Choice
          label={`Review decision ${t.id}`}
          value={decision}
          values={[
            "Reviewed",
            "Approved",
            "Rejected",
            "Revision Required",
            "Verified",
            "Completed",
          ]}
          onChange={setDecision}
        />
        <Choice
          label={`Reviewer specialist ${t.id}`}
          value={reviewer}
          values={AGENTS.map((a) => String(a.id))}
          onChange={setReviewer}
        />
        <Field label="Decision reason">
          <Input
            aria-label={`Decision reason ${t.id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={4000}
          />
        </Field>
        <Field label="Acceptance verification">
          <Input
            aria-label={`Acceptance verification ${t.id}`}
            value={verification}
            onChange={(e) => setVerification(e.target.value)}
            maxLength={8000}
          />
        </Field>
      </div>
      <Field label="Reviewed evidence JSON">
        <Textarea
          aria-label={`Reviewed evidence JSON ${t.id}`}
          value={evidenceChecks}
          onChange={(e) => setEvidenceChecks(e.target.value)}
          maxLength={20000}
          placeholder='[{"classification":"Recommendation","claim":"Your checked claim","source":"unavailable","collectedAt":""}]'
        />
      </Field>
      <Button
        variant="outline"
        disabled={
          busy ||
          !reason.trim() ||
          (decision === "Approved" && !validEvidenceChecks(evidenceChecks))
        }
        onClick={() =>
          submit({
            action: "decision",
            data: {
              task_id: t.id,
              version: t.version,
              reviewer_agent: Number(reviewer),
              decision: decision as
                | "Reviewed"
                | "Approved"
                | "Rejected"
                | "Revision Required"
                | "Verified"
                | "Completed",
              reason,
              verification,
              ...(decision === "Approved" ? { evidence_checks: JSON.parse(evidenceChecks) } : {}),
            },
          })
        }
      >
        Record review / Director decision
      </Button>
      <div className="flex flex-wrap gap-2">
        {["Blocked", "Cancelled", "Assigned", "In Progress", "Under Review"].map((status) => (
          <Button
            key={status}
            size="sm"
            variant="ghost"
            disabled={busy || active || !reason.trim()}
            onClick={() =>
              submit({
                action: "status",
                data: {
                  task_id: t.id,
                  version: t.version,
                  status: status as
                    "Blocked" | "Cancelled" | "Assigned" | "In Progress" | "Under Review",
                  reason,
                },
              })
            }
          >
            {status}
          </Button>
        ))}
      </div>
      {t.agent === 7 && (
        <div className="space-y-3 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            Create a draft in the existing CMS only after exact-version Director approval. No
            approval or publication is transferred.
          </p>
          {t.cms_content_id ? (
            <div>
              <p className="text-sm text-success">CMS draft created: {t.cms_content_id}</p>
              <StudioCmsStatus contentId={t.cms_content_id} />
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Draft title">
                  <Input
                    aria-label={`Draft title ${t.id}`}
                    value={handoffTitle}
                    onChange={(e) => setHandoffTitle(e.target.value)}
                    maxLength={200}
                  />
                </Field>
                <Field label="Draft slug">
                  <Input
                    aria-label={`Draft slug ${t.id}`}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    maxLength={80}
                  />
                </Field>
                <Field label="CMS language code">
                  <Input
                    aria-label={`CMS language code ${t.id}`}
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    maxLength={12}
                  />
                </Field>
                <Choice
                  label={`Content type ${t.id}`}
                  value={contentType}
                  values={["blog_post", "landing_page"]}
                  onChange={setContentType}
                />
              </div>
              <Button
                disabled={
                  busy ||
                  t.status !== "Completed" ||
                  !data.decisions.some(
                    (d) =>
                      d.task_id === t.id &&
                      d.task_version === t.version &&
                      d.reviewer_agent === 6 &&
                      d.decision === "Reviewed",
                  ) ||
                  !data.decisions.some(
                    (d) =>
                      d.task_id === t.id &&
                      d.task_version === t.version &&
                      d.reviewer_agent === 1 &&
                      d.decision === "Verified",
                  ) ||
                  !handoffTitle.trim() ||
                  !slug.trim()
                }
                onClick={() =>
                  submit({
                    action: "handoff",
                    data: {
                      task_id: t.id,
                      version: t.version,
                      title: handoffTitle,
                      slug,
                      language_code: language,
                      content_type: contentType as "blog_post" | "landing_page",
                    },
                  })
                }
              >
                Create CMS draft
              </Button>
            </>
          )}
          <Button asChild variant="link">
            <Link to="/admin/$section" params={{ section: "blog" }}>
              Open existing CMS
            </Link>
          </Button>
        </div>
      )}
    </article>
  );
}
function Records({
  tab,
  campaign,
  data,
  busy,
  submit,
}: {
  tab: string;
  campaign: string;
  data: StudioSnapshot;
  busy: boolean;
  submit: (c: Command) => void;
}) {
  const defaults: Record<string, string> = {
    "Site Plans": "site_plan",
    "Keyword Research": "keyword",
    "Competitor Intelligence": "competitor",
    "URL Architecture": "url",
    "Content Strategy": "brief",
    "Technical Audits": "audit",
  };
  const [kind, setKind] = useState(defaults[tab] ?? "knowledge"),
    [key, setKey] = useState(""),
    [body, setBody] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <Panel title={`${tab} · Versioned record`}>
        <p className="mb-4 text-sm text-muted-foreground">
          One central registry key per market/language. Reusing a key adds a revision without
          deleting history. Include evidence classification, source/date and unavailable metrics;
          URL ownership changes need explicit reasons.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Choice label="Record kind" value={kind} values={RECORD_KINDS} onChange={setKind} />
          <Field label="Central registry key">
            <Input
              aria-label="Central registry key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              maxLength={200}
            />
          </Field>
          <Field label="Record details">
            <Textarea
              aria-label="Record details"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={7}
              maxLength={50000}
            />
          </Field>
          <Field label="Change reason and source">
            <Textarea
              aria-label="Change reason and source"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={7}
              maxLength={4000}
            />
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Enter Markdown notes or a JSON object. Add intent/primary URL for keyword ownership,
          source/date for evidence, protected functions/tests/rollback for technical briefs.
        </p>
        {error && <p role="alert">{error}</p>}
        <Button
          className="mt-4"
          disabled={busy || !key.trim() || !body.trim() || !reason.trim()}
          onClick={() => {
            let details: Record<string, unknown> = {
              notes: body,
              classification: "Unverified assumption",
            };
            if (body.trim().startsWith("{")) {
              try {
                const parsed: unknown = JSON.parse(body);
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
                  throw new Error();
                details = parsed as Record<string, unknown>;
              } catch {
                setError("Enter a valid JSON object or Markdown notes.");
                return;
              }
            }
            setError("");
            submit({
              action: "record",
              data: {
                campaign_id: campaign,
                kind: kind as (typeof RECORD_KINDS)[number],
                registry_key: key,
                body: details,
                reason,
              },
            });
          }}
        >
          Save record revision
        </Button>
      </Panel>
      <Panel title="Central ownership · all campaigns">
        <p className="mb-3 text-xs text-muted-foreground">
          Latest revision per registry key, country and language. Check this before recommending a
          new page.
        </p>
        {data.registry.slice(0, 50).map((r) => (
          <details key={r.id} className="border-b py-3">
            <summary className="cursor-pointer text-sm">
              {r.kind} · {r.registry_key} · {r.country}/{r.language} · v{r.version}
            </summary>
            <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">{r.body}</pre>
          </details>
        ))}
      </Panel>
      <Panel title="Shared register history">
        {data.records
          .slice(0, 50)
          .filter((r) => tab === "Shared Registers" || r.kind === kind)
          .map((r) => (
            <details key={r.id} className="border-b py-3">
              <summary className="cursor-pointer text-sm font-semibold">
                {r.kind} · {r.registry_key} · v{r.version}
              </summary>
              <p className="mt-2 text-xs text-muted-foreground">
                {r.country}/{r.language} · {r.created_at} · {r.reason}
              </p>
              <pre className="mt-3 overflow-auto whitespace-pre-wrap text-xs">{r.body}</pre>
            </details>
          ))}
        {!data.records.length && (
          <p className="text-sm text-muted-foreground">
            No records yet. Research is never invented or automatically approved.
          </p>
        )}
      </Panel>
    </>
  );
}
function SettingsForm({
  data,
  busy,
  submit,
}: {
  data: StudioSnapshot;
  busy: boolean;
  submit: (c: Command) => void;
}) {
  const [enabled, setEnabled] = useState(data.settings.execution_enabled),
    [instruction, setInstruction] = useState(data.settings.owner_instruction);
  return (
    <Panel title="Department settings and execution gate">
      <p className="mb-4 text-sm text-muted-foreground">
        Framework version {GOVERNANCE_VERSION}. Setup does not start an audit or campaign. Enable
        only after the owner directs SEO execution. In-app runs use OpenAI Responses with official
        web search; ChatGPT MCP connection is separate. Generated outputs require independent
        review. No publication or technical remediation is automatic.
      </p>
      <label className="flex items-center gap-3 text-sm">
        <Checkbox checked={enabled} onCheckedChange={(v) => setEnabled(v === true)} />
        Owner authorizes specialist execution after setup
      </label>
      <Field label="Owner instruction">
        <Textarea
          aria-label="Owner instruction"
          className="mt-4"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          maxLength={4000}
        />
      </Field>
      <Button
        className="mt-4"
        disabled={busy || !instruction.trim()}
        onClick={() =>
          submit({
            action: "settings",
            data: { execution_enabled: enabled, owner_instruction: instruction },
          })
        }
      >
        Save department settings
      </Button>
      <div className="mt-6 space-y-2">
        {AGENTS.map((a) => (
          <Button
            key={a.id}
            variant="outline"
            className="mr-2"
            onClick={() =>
              downloadStudio(
                operatingDocument(a.id),
                `agent-${String(a.id).padStart(2, "0")}-instructions.md`,
              )
            }
          >
            Agent {a.id} instructions
          </Button>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <a
          className="text-sm text-primary underline"
          href="/downloads/seo-department/templates.md"
          download
        >
          Download department templates
        </a>
        <a
          className="text-sm text-primary underline"
          href="/downloads/seo-department/registers.csv"
          download
        >
          Download register template
        </a>
        <Button
          variant="outline"
          onClick={() =>
            downloadStudio(
              csv(
                data.decisions.map((d) => ({
                  task: d.task_id,
                  version: d.task_version,
                  decision: d.decision,
                  reason: d.reason,
                  verification: d.verification,
                })),
              ),
              "yaarzo-decision-log.csv",
              "text/csv;charset=utf-8",
            )
          }
        >
          Export decision log
        </Button>
      </div>
    </Panel>
  );
}

function CampaignStatus({
  campaign,
  status,
  busy,
  submit,
}: {
  campaign: string;
  status: string;
  busy: boolean;
  submit: (c: Command) => void;
}) {
  const [next, setNext] = useState(status),
    [reason, setReason] = useState("");
  return (
    <div className="mt-3 grid gap-2 md:grid-cols-3">
      <Choice
        label={`Campaign status ${campaign}`}
        value={next}
        values={[
          "Not Started",
          "Assigned",
          "In Progress",
          "Review",
          "Approved",
          "Completed",
          "Blocked",
          "Rejected",
          "Needs Revision",
          "Deferred",
        ]}
        onChange={setNext}
      />
      <Input
        aria-label={`Campaign change reason ${campaign}`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={4000}
      />
      <Button
        disabled={busy || next === status || !reason.trim()}
        onClick={() =>
          submit({
            action: "campaign_status",
            data: {
              campaign_id: campaign,
              status: next as (typeof import("@/lib/seo-studio/governance").STATUS)[number],
              reason,
            },
          })
        }
      >
        Save campaign status
      </Button>
    </div>
  );
}

function validEvidenceChecks(value: string) {
  try {
    const parsed = JSON.parse(value);
    return (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.length <= 50 &&
      parsed.every(
        (e) =>
          e &&
          typeof e.claim === "string" &&
          e.claim.trim() &&
          typeof e.classification === "string" &&
          typeof e.source === "string" &&
          typeof e.collectedAt === "string",
      )
    );
  } catch {
    return false;
  }
}
