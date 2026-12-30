import { useState } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Sparkles, ShieldCheck, Settings2, CheckCircle2 } from "lucide-react";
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
import {
  getArticleProviders,
  generateArticle,
  resumeArticle,
  saveArticleProviderModels,
} from "@/lib/seo-studio/article.functions";
import { getStudio, saveStudio } from "@/lib/seo-studio/studio.functions";
import {
  articleInput,
  ARTICLE_ORDER,
  ARTICLE_STAGES,
  ARTICLE_RECIPE_KEY,
  taskCanRun,
  decodeArticleDraft,
  encodeArticleDraft,
  recipeFromRecord,
  type ArticleProvider,
  type ArticleDraft,
} from "@/lib/seo-studio/article";
import type { StudioSnapshot, StudioTask } from "@/lib/seo-studio/schemas";
import { MARKETS } from "@/lib/seo-studio/governance";
const route = getRouteApi("/admin/$section");
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder="Select a configured model" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
export function ArticleGenerator({ identity }: { identity: string }) {
  const search = route.useSearch(),
    navigate = route.useNavigate();
  const loadProviders = useServerFn(getArticleProviders),
    generate = useServerFn(generateArticle),
    resume = useServerFn(resumeArticle),
    load = useServerFn(getStudio);
  const qc = useQueryClient();
  const providers = useQuery({
    queryKey: ["article-providers", identity],
    queryFn: () => loadProviders({ data: { test: false } }),
    retry: false,
  });
  const test = useMutation({
    mutationFn: () => loadProviders({ data: { test: true } }),
    onSuccess: (data) => qc.setQueryData(["article-providers", identity], data),
  });
  const [provider, setProvider] = useState<ArticleProvider>("openai"),
    [model, setModel] = useState(""),
    [type, setType] = useState("SEO Blog Article"),
    [country, setCountry] = useState("IN"),
    [message, setMessage] = useState("");
  const config = providers.data?.find((p) => p.provider === provider);
  const selectedModel = model || config?.defaultModel || "";
  const campaign = search.campaign;
  const snapshot = useQuery({
    queryKey: ["article-workspace", identity, campaign],
    enabled: !!campaign,
    queryFn: () => load({ data: { campaign: campaign ?? null, page: 0 } }),
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof generate>[0]) => generate(input),
    onSuccess: async (result) => {
      setMessage(result.message);
      await navigate({
        search: {
          ...search,
          campaign: result.campaign,
          studioTab: "Article Generator",
          studioPage: 0,
        },
      });
      await qc.invalidateQueries({ queryKey: ["article-workspace", identity] });
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Generation could not start."),
  });
  const continuation = useMutation({
    mutationFn: () => resume({ data: { campaign: campaign ?? "" } }),
    onSuccess: (result) => setMessage(result.message),
    onError: (error) => setMessage(error instanceof Error ? error.message : "Generation stopped."),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["article-workspace", identity] });
      await qc.invalidateQueries({ queryKey: ["seo-studio", identity] });
    },
  });
  const busy = mutation.isPending || continuation.isPending;
  return (
    <div className="space-y-5" data-testid="article-generator">
      <section className="premium-panel rounded-2xl border bg-card p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3 text-primary">
            <FileText className="size-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              From idea to review-ready draft
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold">AI Article Generator</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              One brief. Your existing seven specialists. Every source and approval retained.
            </p>
          </div>
        </div>
        <form
          className="mt-6 grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            const f = new FormData(event.currentTarget);
            const parsed = articleInput.safeParse({
              topic: f.get("topic"),
              contentType: type,
              country,
              language: f.get("language"),
              targetUrl: f.get("targetUrl"),
              provider,
              model: selectedModel,
            });
            if (!parsed.success) {
              setMessage(parsed.error.issues[0]?.message ?? "Check your brief.");
              return;
            }
            setMessage("");
            mutation.mutate({ data: parsed.data });
          }}
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="article-topic">Article Topic / Primary Keyword</Label>
            <Input
              id="article-topic"
              name="topic"
              required
              maxLength={300}
              placeholder="What should your article help readers understand?"
              disabled={busy}
            />
          </div>
          <Choice
            label="Content Type"
            value={type}
            options={["SEO Blog Article", "Landing Page", "Pillar Page", "Content Refresh"].map(
              (value) => ({ value, label: value }),
            )}
            onChange={setType}
          />
          <Choice
            label="Target Country"
            value={country}
            options={Object.entries(MARKETS).map(([value, label]) => ({ value, label }))}
            onChange={setCountry}
          />
          <div className="space-y-2">
            <Label htmlFor="article-language">Content Language</Label>
            <Input
              id="article-language"
              name="language"
              defaultValue="English"
              required
              maxLength={40}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="article-target">Target URL (optional)</Label>
            <Input
              id="article-target"
              name="targetUrl"
              type="url"
              maxLength={500}
              disabled={busy}
            />
            <p className="text-xs text-muted-foreground">
              Use an existing page for content refresh. No URL is fetched automatically.
            </p>
          </div>
          <Choice
            label="AI Provider"
            value={provider}
            options={[
              { value: "openai", label: "OpenAI" },
              { value: "anthropic", label: "Anthropic" },
              { value: "scalemax", label: "ScaleMax (admin-enabled)" },
            ]}
            onChange={(value) => {
              setProvider(
                value === "scalemax" ? "scalemax" : value === "anthropic" ? "anthropic" : "openai",
              );
              setModel("");
            }}
          />
          <Choice
            label="AI Model"
            value={selectedModel}
            options={(config?.models ?? []).map((value) => ({ value, label: value }))}
            onChange={setModel}
          />
          <div className="rounded-xl border bg-muted/30 p-4 text-sm sm:col-span-2">
            <p className="font-semibold">
              {provider === "scalemax"
                ? "ScaleMax"
                : provider === "openai"
                  ? "OpenAI"
                  : "Anthropic"}{" "}
              ·{" "}
              {providers.isPending
                ? "Checking configuration…"
                : (config?.status ?? "Configuration unavailable")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {config?.detail ??
                "Configuration-administrator access is required for private provider settings."}
            </p>
            {providers.isError && (
              <p role="alert" className="mt-2">
                Could not load provider configuration. No AI request was sent.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => test.mutate()}
                disabled={test.isPending || busy}
              >
                {test.isPending ? "Testing connection…" : "Test provider connections"}
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link
                  to="/admin/$section"
                  params={{ section: "seo-studio" }}
                  search={{ ...search, studioTab: "AI Provider Settings" }}
                >
                  <Settings2 className="size-4" />
                  Provider settings
                </Link>
              </Button>
            </div>
            {test.isError && (
              <p role="alert" className="mt-2">
                Connection test unavailable. Configuration-administrator permission is required.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="submit"
              disabled={
                busy ||
                !selectedModel ||
                config?.status === "Not Configured" ||
                config?.status === "Connection Error" ||
                !config?.models.some((value) => value === selectedModel)
              }
            >
              <Sparkles className="size-4" />
              {busy ? "Preparing saved SEO stages…" : "Generate SEO Content"}
            </Button>
            <p className="text-xs text-muted-foreground">
              New brief creates a saved campaign. Existing work is never overwritten.
            </p>
          </div>
        </form>
      </section>
      {message && (
        <p role="status" className="rounded-xl border bg-accent p-4 text-sm">
          {message}
        </p>
      )}
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
        Dependent stages pause for existing human reviews. Native web research retains source
        references; unsourced metrics remain unavailable. Nothing publishes automatically.
      </p>
      {campaign && snapshot.isPending && <p role="status">Loading saved article workspace…</p>}
      {snapshot.isError && (
        <div role="alert">
          Saved workspace could not load.{" "}
          <Button variant="outline" onClick={() => snapshot.refetch()}>
            Reload workspace
          </Button>
        </div>
      )}
      {snapshot.data && campaign && (
        <ArticleWorkspace
          key={campaign}
          data={snapshot.data}
          campaign={campaign}
          busy={busy}
          resume={() => continuation.mutate()}
          identity={identity}
        />
      )}
      {!campaign && (
        <section className="rounded-2xl border border-dashed p-6">
          <h3 className="font-semibold">Your article workspace appears here</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Generated copy, SEO notes, research and quality checks stay together. Reopen saved
            articles from Campaigns.
          </p>
        </section>
      )}
    </div>
  );
}
function ArticleWorkspace({
  data,
  campaign,
  busy,
  resume,
  identity,
}: {
  data: StudioSnapshot;
  campaign: string;
  busy: boolean;
  resume: () => void;
  identity: string;
}) {
  const search = route.useSearch();
  const writer = data.tasks.find(
    (task) => task.agent === 7 && task.objective.startsWith("[Department pipeline]"),
  );
  const recipeRecord = data.records.find((record) => record.registry_key === ARTICLE_RECIPE_KEY);
  const recipe = recipeRecord ? recipeFromRecord(recipeRecord.body) : null;
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Article workspace</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.campaigns.find((c) => c.id === campaign)?.name} ·{" "}
            {recipe?.success ? `${recipe.data.provider} / ${recipe.data.model}` : "Saved campaign"}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={resume}
          disabled={
            busy ||
            !data.settings.execution_enabled ||
            !data.tasks.some((t) => taskCanRun(t, data.tasks, data.runs))
          }
        >
          Continue available stages
        </Button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {ARTICLE_ORDER.map((agent) => {
          const task = data.tasks.find(
            (t) => t.agent === agent && t.objective.startsWith("[Department pipeline]"),
          );
          return (
            <li key={agent} className="rounded-lg border p-3 text-sm">
              <span className="font-semibold">{ARTICLE_STAGES[agent]}</span>
              <p className="mt-1 text-xs text-muted-foreground">
                {task?.status ?? "Not assigned"}
                {task &&
                task.dependencies.length > 0 &&
                !taskCanRun(task, data.tasks, data.runs) &&
                task.status === "Assigned"
                  ? " · awaiting reviewed dependencies"
                  : ""}
              </p>
            </li>
          );
        })}
      </ol>
      {writer?.deliverable ? (
        <ArticleEditor key={`${writer.id}:${writer.version}`} task={writer} identity={identity} />
      ) : (
        <p className="rounded-lg bg-muted/30 p-4 text-sm text-muted-foreground">
          The final article will appear after the writing stage. Review completed research before
          continuing dependent stages.
        </p>
      )}
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">
          Research, SEO information and quality checklist
        </summary>
        <p className="mt-3 text-xs text-muted-foreground">
          Generated findings are unverified until independently reviewed. Sources and dates are
          retained in original run output. Volume, difficulty and rankings are unavailable without
          measured evidence.
        </p>
        {data.tasks
          .filter((t) => t.deliverable && t.agent !== 7)
          .map((t) => (
            <article key={t.id} className="mt-4">
              <h3 className="font-semibold">
                {ARTICLE_STAGES[t.agent]} · v{t.version}
              </h3>
              <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs">
                {t.deliverable}
              </pre>
            </article>
          ))}
        {data.runs.map((run) => (
          <details key={run.id} className="mt-3 border-t pt-3">
            <summary className="cursor-pointer text-xs">
              Run {run.id} · {run.status}
            </summary>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs">
              {run.output}
            </pre>
          </details>
        ))}
      </details>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link
            to="/admin/$section"
            params={{ section: "seo-studio" }}
            search={{ ...search, campaign, studioTab: "Approval and Reviews", studioPage: 0 }}
          >
            <CheckCircle2 className="size-4" />
            Approve for CMS Handoff
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link
            to="/admin/$section"
            params={{ section: "seo-studio" }}
            search={{ ...search, campaign, studioTab: "Agent Runs", studioPage: 0 }}
          >
            Advanced execution history
          </Link>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Handoff opens the existing exact-version human review process. It does not approve or
        publish this article.
      </p>
    </section>
  );
}
export function ArticleEditor({ task, identity }: { task: StudioTask; identity: string }) {
  const [draft, setDraft] = useState<ArticleDraft>(() => decodeArticleDraft(task.deliverable)),
    [message, setMessage] = useState(""),
    [reason, setReason] = useState("");
  const save = useServerFn(saveStudio),
    qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof save>[0]) => save(input),
    onSuccess: async () => {
      setMessage("Saved for review. Previous approvals do not apply to edited content.");
      await qc.invalidateQueries({ queryKey: ["article-workspace", identity] });
      await qc.invalidateQueries({ queryKey: ["seo-studio", identity] });
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Draft could not save."),
  });
  const dirty = JSON.stringify(draft) !== JSON.stringify(decodeArticleDraft(task.deliverable));
  return (
    <article className="space-y-4 border-t pt-5">
      <h3 className="font-display text-lg font-bold">Edit your article · v{task.version}</h3>
      {(
        [
          ["headline", "Article headline"],
          ["seoTitle", "SEO title"],
          ["metaDescription", "Meta description"],
        ] as const
      ).map(([key, label]) => (
        <div key={key} className="space-y-2">
          <Label htmlFor={`article-${key}`}>{label}</Label>
          <Input
            id={`article-${key}`}
            value={draft[key]}
            maxLength={key === "metaDescription" ? 500 : 200}
            onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          />
        </div>
      ))}
      <div className="space-y-2">
        <Label htmlFor="article-body">Article content</Label>
        <Textarea
          id="article-body"
          value={draft.body}
          rows={18}
          maxLength={50000}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={mutation.isPending || !dirty || !draft.body.trim()}
          onClick={() => {
            try {
              mutation.mutate({
                data: {
                  action: "deliverable",
                  data: {
                    task_id: task.id,
                    version: task.version,
                    deliverable: encodeArticleDraft(draft),
                  },
                },
              });
            } catch {
              setMessage("Article exceeds the supported draft size. Shorten it before saving.");
            }
          }}
        >
          Save Draft
        </Button>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft.body);
              setMessage("Article copied.");
            } catch {
              setMessage("Copy unavailable. Select the article text and copy manually.");
            }
          }}
        >
          Copy Article
        </Button>
      </div>
      <div className="space-y-2">
        <Label htmlFor="article-revision">Revision instructions</Label>
        <Textarea
          id="article-revision"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={4000}
        />
        <Button
          variant="outline"
          disabled={
            mutation.isPending ||
            dirty ||
            !reason.trim() ||
            !["Submitted for Review", "Under Review", "Review"].includes(task.status)
          }
          onClick={() =>
            mutation.mutate({
              data: {
                action: "decision",
                data: {
                  task_id: task.id,
                  version: task.version,
                  reviewer_agent: 1,
                  decision: "Revision Required",
                  reason,
                  verification: "",
                },
              },
            })
          }
        >
          Request Revision / Regenerate Article
        </Button>
        <p className="text-xs text-muted-foreground">
          Save edits first. Request a revision, then continue eligible stages; no automatic replay
          of completed or unknown runs.
        </p>
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </article>
  );
}
export function ArticleProviderSettings({ identity }: { identity: string }) {
  const load = useServerFn(getArticleProviders),
    qc = useQueryClient();
  const query = useQuery({
    queryKey: ["article-providers", identity],
    queryFn: () => load({ data: { test: false } }),
    retry: false,
  });
  const test = useMutation({
    mutationFn: () => load({ data: { test: true } }),
    onSuccess: (data) => qc.setQueryData(["article-providers", identity], data),
  });
  return (
    <section className="premium-panel space-y-5 rounded-2xl border bg-card p-5">
      <h2 className="font-display text-xl font-bold">AI Provider Settings</h2>
      <p className="text-sm text-muted-foreground">
        Private settings require a configuration administrator. Existing Lovable AI and ChatGPT
        settings are not changed.
      </p>
      {query.data?.map((provider) => (
        <div key={provider.provider} className="rounded-xl border p-4">
          <h3 className="font-semibold">
            {provider.provider === "scalemax"
              ? "ScaleMax"
              : provider.provider === "openai"
                ? "OpenAI"
                : "Anthropic"}{" "}
            · {provider.status}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">{provider.detail}</p>
          <p className="mt-2 text-xs">Default model: {provider.defaultModel || "Not configured"}</p>
          <p className="mt-1 break-words text-xs">
            Approved models: {provider.configuredModels.join(", ") || "None"}
          </p>
          {provider.provider === "scalemax" ? (
            <Button asChild variant="outline">
              <Link
                to="/admin/$section"
                params={{ section: "ai-social" }}
                search={{ aiTab: "settings" }}
              >
                Configure ScaleMax SEO and budgets
              </Link>
            </Button>
          ) : (
            <ProviderModelForm
              key={`${provider.provider}:${provider.version}`}
              provider={provider.provider}
              models={provider.configuredModels}
              defaultModel={provider.defaultModel}
              version={provider.version}
              identity={identity}
            />
          )}
        </div>
      ))}
      {query.isPending && <p role="status">Loading private provider settings…</p>}
      {(query.isError || test.isError) && (
        <p role="alert">
          Provider settings unavailable. Configuration-administrator access is required.
        </p>
      )}
      <Button disabled={test.isPending} onClick={() => test.mutate()}>
        {test.isPending ? "Testing connections…" : "Test provider connections"}
      </Button>
      <div className="space-y-3 rounded-xl bg-muted/30 p-4 text-sm">
        <p>
          Keys belong only in Project Settings → Secrets, your hosting environment, or the existing
          encrypted secret manager. Never paste them into an article brief.
        </p>
        <p>
          OpenAI: <code>OPENAI_API_KEY</code>, <code>YAARZO_OPENAI_MODELS</code>,{" "}
          <code>YAARZO_OPENAI_DEFAULT_MODEL</code>.
        </p>
        <p>
          Anthropic: <code>ANTHROPIC_API_KEY</code>, <code>YAARZO_ANTHROPIC_MODELS</code>,{" "}
          <code>YAARZO_ANTHROPIC_DEFAULT_MODEL</code>.
        </p>
        <p>
          Model lists are comma-separated exact provider IDs. Configure only models tested for the
          implemented structured-output API. The default must belong to that list; connection
          testing intersects it with authenticated model discovery. No hardcoded model list or
          provider fallback.
        </p>
        <Button asChild variant="outline">
          <Link to="/admin/integrations" search={{ tab: "security" }}>
            Open existing encrypted secret manager
          </Link>
        </Button>
      </div>
    </section>
  );
}
function ProviderModelForm({
  provider,
  models,
  defaultModel,
  version,
  identity,
}: {
  provider: ArticleProvider;
  models: string[];
  defaultModel: string;
  version: number;
  identity: string;
}) {
  const [list, setList] = useState(models.join(", ")),
    [selected, setSelected] = useState(defaultModel),
    [confirm, setConfirm] = useState(false);
  const save = useServerFn(saveArticleProviderModels),
    qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof save>[0]) => save(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["article-providers", identity] });
    },
  });
  const options = [
    ...new Set(
      list
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  return (
    <form
      className="mt-4 space-y-3 border-t pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!confirm) return;
        mutation.mutate({
          data: {
            provider,
            models: options,
            defaultModel: selected,
            expectedVersion: version,
            confirm: true,
          },
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={`${provider}-models`}>Compatible {provider} model IDs</Label>
        <Input
          id={`${provider}-models`}
          value={list}
          onChange={(e) => setList(e.target.value)}
          maxLength={8000}
        />
        <p className="text-xs text-muted-foreground">
          Comma-separated exact IDs, approved for this provider's structured-output API.
        </p>
      </div>
      <Choice
        label={`Default ${provider} model`}
        value={selected}
        options={options.map((value) => ({ value, label: value }))}
        onChange={setSelected}
      />
      <label className="flex items-start gap-2 text-xs">
        <Checkbox checked={confirm} onCheckedChange={(v) => setConfirm(v === true)} />I authorize
        replacing this provider's model settings only. Existing API keys and other AI settings stay
        unchanged.
      </label>
      <Button
        type="submit"
        variant="outline"
        disabled={!confirm || mutation.isPending || !options.includes(selected)}
      >
        Save {provider} model settings
      </Button>
      {mutation.isError && (
        <p role="alert">
          Model settings were not saved. Reload to check permissions or a newer configuration.
        </p>
      )}
      {mutation.isSuccess && (
        <p role="status">Model settings saved. Test the provider connection before generating.</p>
      )}
    </form>
  );
}
