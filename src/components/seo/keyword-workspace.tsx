import { useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, Download, ShieldCheck, Target, Layers, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminStatCard } from "@/components/admin/admin-ui";
import {
  getKeywords,
  saveKeyword,
  startKeywordCampaign,
  getKeywordTasks,
} from "@/lib/seo/keywords.functions";
import {
  keywordCommand,
  keywordInput,
  intents,
  discoveries,
  type Keyword,
} from "@/lib/seo/keywords.schemas";
import {
  keywordsCsv,
  metricText,
  parseKeywordDeliverable,
  ownershipWarnings,
  competitorComparison,
} from "@/lib/seo/keywords";
import { SEO_COUNTRIES, SEO_LANGUAGES, seoContentPath } from "@/lib/seo/seo.constants";
import { getSeoEditorContext } from "@/lib/seo/seo.functions";
import { downloadStudio } from "@/lib/seo-studio/export";
import { runStudioAgent } from "@/lib/seo-studio/studio.functions";
import { StudioConnection } from "@/components/seo-studio/connection";
import type { SeoScope } from "./use-seo-action";
import { SeoField, SeoPanel, SeoNotice } from "./seo-ui";
import { z } from "zod";
export function KeywordSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value || "all"} value={o.value || "all"}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
const opts = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "This action could not complete.";
export function KeywordWorkspace({ scope, section }: { scope: SeoScope; section: string }) {
  const search = useSearch({ from: "/admin/$section" });
  const navigate = useNavigate({ from: "/admin/$section" });
  const campaign = z.string().uuid().safeParse(search.campaign);
  const campaignId = campaign.success ? campaign.data : null;
  const page = Math.min(10000, Math.max(0, Math.floor(search.keywordPage ?? 0)));
  const input = {
    campaign: campaignId,
    search: search.keywordSearch ?? "",
    status:
      section === "keyword-bank" || section === "keyword-mapping"
        ? "approved"
        : (search.keywordStatus ?? ""),
    intent: search.keywordIntent ?? "",
    priority: search.keywordPriority ?? "",
    country: search.keywordCountry ?? "",
    sort: search.keywordSort ?? "newest",
    page,
    section,
  };
  const load = useServerFn(getKeywords);
  const client = useQueryClient();
  const save = useServerFn(saveKeyword);
  const query = useQuery({
    queryKey: [...scope, "keywords", input],
    queryFn: () => load({ data: input }),
    retry: false,
  });
  const competitorBank = useQuery({
    queryKey: [...scope, "competitor-bank", campaignId],
    queryFn: () =>
      load({
        data: { ...input, search: "", status: "approved", page: 0, section: "keyword-bank" },
      }),
    enabled: section === "competitor-keywords",
    retry: false,
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [active, setActive] = useState<Keyword | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const mutation = useMutation({
    mutationFn: (data: z.infer<typeof keywordCommand>) => save({ data }),
    onSuccess: async () => {
      setMessage("Saved. History and counts have been refreshed.");
      setActive(null);
      setSelected([]);
      await client.invalidateQueries({ queryKey: ["seo"] });
      await client.invalidateQueries({ queryKey: ["seo-studio"] });
    },
  });
  const run = (data: unknown) => {
    try {
      mutation.mutate(keywordCommand.parse(data));
    } catch (e) {
      setMessage(errorText(e));
    }
  };
  const update = (
    key:
      | "campaign"
      | "keywordSearch"
      | "keywordStatus"
      | "keywordIntent"
      | "keywordPriority"
      | "keywordCountry"
      | "keywordSort"
      | "keywordPage",
    value: string | number,
  ) =>
    navigate({
      search: (prev) => ({
        ...prev,
        [key]: value,
        ...(key !== "keywordPage" ? { keywordPage: 0 } : {}),
      }),
    });
  if (query.isPending) return <p role="status">Loading keyword workspace…</p>;
  if (query.isError)
    return (
      <SeoNotice tone="error">
        {errorText(query.error)}{" "}
        <Button variant="outline" onClick={() => query.refetch()}>
          Retry keyword workspace
        </Button>
      </SeoNotice>
    );
  const data = query.data;
  const warnings = ownershipWarnings(data.keywords);
  return (
    <div className="space-y-5">
      <SeoNotice tone="info">
        Saved evidence, not simulated results. Metrics without a source are unavailable. Ranking
        observations are manual, not continuous monitoring. Research execution is{" "}
        {data.execution_enabled ? "enabled by the owner" : "OFF"}; saving a campaign does not start
        research.
      </SeoNotice>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KeywordSelect
          label="Research campaign"
          value={campaignId ?? ""}
          options={[
            { value: "", label: "All campaigns" },
            ...data.campaigns.map((c) => ({
              value: c.id,
              label: `${c.name} · ${c.country} / ${c.language}`,
            })),
          ]}
          onChange={(v) => {
            setSelected([]);
            setActive(null);
            void update("campaign", v);
          }}
        />
        <SeoField label="Search saved keywords" htmlFor="keyword-search">
          <Input
            id="keyword-search"
            value={input.search}
            onChange={(e) => void update("keywordSearch", e.target.value)}
          />
        </SeoField>
        <KeywordSelect
          label="Review status"
          value={input.status}
          options={[
            { value: "", label: "All statuses" },
            ...opts(["draft", "in_review", "approved", "rejected"]),
          ]}
          onChange={(v) => void update("keywordStatus", v)}
        />
        <KeywordSelect
          label="Filter intent"
          value={input.intent}
          options={[{ value: "", label: "All intents" }, ...opts(intents)]}
          onChange={(v) => void update("keywordIntent", v)}
        />
        <KeywordSelect
          label="Filter country"
          value={input.country}
          options={[
            { value: "", label: "All countries" },
            ...SEO_COUNTRIES.map((c) => ({ value: c.code, label: c.label })),
          ]}
          onChange={(v) => void update("keywordCountry", v)}
        />
        <KeywordSelect
          label="Filter priority"
          value={input.priority}
          options={[{ value: "", label: "All priorities" }, ...opts(["P0", "P1", "P2", "P3"])]}
          onChange={(v) => void update("keywordPriority", v)}
        />
        <KeywordSelect
          label="Sort keywords"
          value={input.sort}
          options={opts(["newest", "keyword", "priority"])}
          onChange={(v) => void update("keywordSort", v)}
        />
        <Button
          className="self-end"
          variant="outline"
          disabled={!data.keywords.length}
          onClick={() =>
            downloadStudio(
              keywordsCsv(data.keywords.filter((k) => !selected.length || selected.includes(k.id))),
              "yaarzo-keywords.csv",
              "text/csv;charset=utf-8",
            )
          }
        >
          <Download className="size-4" /> Export {selected.length ? "selected" : "current page"} CSV
        </Button>
      </div>
      {message && <SeoNotice tone="info">{message}</SeoNotice>}
      {mutation.isError && <SeoNotice tone="error">{errorText(mutation.error)}</SeoNotice>}
      {section === "keyword-research" && (
        <>
          <ResearchForm onCreated={(id) => void update("campaign", id)} />
          <StudioConnection identity={scope[1]} />
          {campaignId && (
            <ResearchTasks
              scope={scope}
              campaign={campaignId}
              enabled={data.execution_enabled}
              onImport={(items) =>
                run({
                  action: "import",
                  data: {
                    campaign_id: campaignId,
                    reason:
                      "Imported saved specialist deliverable; requires independent Director review",
                    ...items,
                  },
                })
              }
            />
          )}
          <KeywordImport campaign={campaignId} busy={mutation.isPending} onSave={run} />
        </>
      )}
      {section === "keyword-clusters" && (
        <>
          <ClusterForm campaign={campaignId} busy={mutation.isPending} onSave={run} />
          <SeoPanel
            title="Saved keyword clusters"
            description="Membership must match campaign, intent, topic and audience. Primary, secondary, supporting and question roles are recorded."
          >
            {data.clusters.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {data.clusters.map((c) => (
                  <article key={c.id} className="rounded-lg border p-4">
                    <h3 className="font-bold">{c.name}</h3>
                    <p className="text-sm">
                      Primary: {c.primary_keyword} · {c.priority}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {c.intent} · {c.topic} · {c.audience} · {c.member_count} keywords
                    </p>
                    <p className="text-sm">
                      {c.content_type} · {c.recommended_url || "Target not recommended"}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">{c.reason}</p>
                    <ul className="mt-2 text-sm">
                      {data.keywords
                        .filter((k) => k.cluster_id === c.id)
                        .map((k) => (
                          <li key={k.id}>
                            {k.keyword} · {k.cluster_role}
                          </li>
                        ))}
                    </ul>
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No clusters saved. Select a campaign and define a cluster.
              </p>
            )}
          </SeoPanel>
        </>
      )}
      {section === "ranking-tracker" && (
        <SeoPanel
          title="Ranking observation history"
          description="Up to 100 latest saved observations. No ranking provider is connected by this module; add only observations you have verified."
        >
          {data.rankings.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Keyword",
                      "URL",
                      "Engine",
                      "Country / device",
                      "Position",
                      "Date",
                      "Provider / evidence",
                    ].map((h) => (
                      <th className="p-2" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rankings.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-2">{r.keyword}</td>
                      <td>{r.target_url}</td>
                      <td>{r.engine}</td>
                      <td>
                        {r.country} / {r.device}
                      </td>
                      <td>{r.position}</td>
                      <td>{r.observed_at}</td>
                      <td>
                        <a
                          href={r.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary underline"
                        >
                          {r.provider}
                        </a>
                        <p>{r.evidence}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground">No verified ranking observations saved.</p>
          )}
        </SeoPanel>
      )}
      {section === "competitor-keywords" && (
        <SeoNotice tone="info">
          Agent 03 owns competitor intelligence. Shared keywords and gaps are saved opportunities,
          not inferred competitor rankings. Provider metrics remain independently unverified until
          reviewed.
        </SeoNotice>
      )}
      {section === "competitor-keywords" && (
        <SeoPanel
          title="Saved competitor keyword comparison"
          description="Comparison against up to 50 approved keywords in this campaign. Shared/missing labels refer only to saved inventory, not live competitor traffic."
        >
          {competitorBank.isPending ? (
            <p>Loading approved inventory…</p>
          ) : competitorBank.isError ? (
            <p>Approved inventory comparison unavailable.</p>
          ) : (
            <ul className="divide-y text-sm">
              {competitorComparison(data.keywords, competitorBank.data.keywords).map((c) => (
                <li key={c.id} className="py-3">
                  <p className="font-medium">
                    {c.keyword} · {c.competitor}
                  </p>
                  <p>
                    {c.shared ? "Shared keyword" : "Missing from saved Yaarzo inventory"}
                    {c.contentGap ? " · Content topic gap" : ""}
                    {c.intentDifference ? " · Search intent difference" : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Suggested existing target: {c.suggestedUrl}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SeoPanel>
      )}
      {section === "keyword-mapping" && (
        <SeoNotice tone="info">
          Agent 04 owns URL architecture. Approved keywords must map to an existing Yaarzo
          destination or CMS record. Conflicting primary ownership is blocked across campaigns for
          the same market and language.
        </SeoNotice>
      )}
      <SeoPanel
        title={section === "keyword-bank" ? "Approved Keyword Bank" : "Keyword records"}
        description={`${data.total} matching saved records · 50 per page. Select a keyword to review evidence, map a URL, assign a cluster or record a ranking.`}
      >
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <Input
            aria-label="Bulk submission reason"
            placeholder="Reason for submitting selected keywords"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="max-w-md"
          />
          <Button
            variant="outline"
            disabled={!selected.length || !reason.trim() || mutation.isPending}
            onClick={async () => {
              let saved = 0;
              try {
                for (const k of data.keywords.filter((k) => selected.includes(k.id))) {
                  await save({
                    data: keywordCommand.parse({
                      action: "submit",
                      data: { id: k.id, version: k.version, campaign_id: k.campaign_id, reason },
                    }),
                  });
                  saved++;
                }
                setMessage(`${saved} keywords submitted for Agent 01 review.`);
              } catch (e) {
                setMessage(`${saved} submitted; remaining items were not saved. ${errorText(e)}`);
              } finally {
                setSelected([]);
                await client.invalidateQueries({ queryKey: ["seo"] });
              }
            }}
          >
            Submit selected for review
          </Button>
          <span className="text-xs text-muted-foreground">{selected.length} selected</span>
        </div>
        {data.keywords.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1400px] text-left text-xs">
              <thead>
                <tr>
                  {[
                    "Select",
                    "Keyword / market",
                    "Intent / discovery",
                    "Volume",
                    "Difficulty",
                    "CPC",
                    "SERP features / competition",
                    "Priority / review",
                    "Ranking",
                    "Target / cluster",
                    "Source / date / verification",
                    "Competitor / opportunity",
                  ].map((h) => (
                    <th className="p-2" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.keywords.map((k) => {
                  const rank = data.rankings.find((r) => r.keyword_id === k.id);
                  return (
                    <tr key={k.id} className="border-t align-top">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${k.keyword}`}
                          checked={selected.includes(k.id)}
                          onChange={(e) =>
                            setSelected((prev) =>
                              e.target.checked ? [...prev, k.id] : prev.filter((id) => id !== k.id),
                            )
                          }
                        />
                      </td>
                      <td className="p-2">
                        <button
                          className="text-left font-semibold text-primary underline"
                          onClick={() => setActive(k)}
                        >
                          {k.keyword}
                        </button>
                        <p>
                          {k.country} / {k.language}
                        </p>
                      </td>
                      <td className="p-2">
                        {k.intent}
                        <p>{k.discovery}</p>
                      </td>
                      <td className="p-2">{metricText(k, "volume")}</td>
                      <td className="p-2">{metricText(k, "difficulty")}</td>
                      <td className="p-2">{metricText(k, "cpc")}</td>
                      <td className="p-2">
                        {metricText(k, "serp_features")}
                        <p>{metricText(k, "competition")}</p>
                      </td>
                      <td className="p-2">
                        {k.priority}
                        <p>
                          {k.status} · v{k.version}
                        </p>
                      </td>
                      <td className="p-2">
                        {rank ? `${rank.position} · ${rank.observed_at}` : "Unavailable"}
                      </td>
                      <td className="p-2">
                        {k.target_url || "Unmapped"}
                        <p>
                          {k.cluster_id
                            ? data.clusters.find((c) => c.id === k.cluster_id)?.name
                            : "No cluster"}
                        </p>
                        {warnings.includes(k.id) && (
                          <p className="text-alert">Cannibalization warning</p>
                        )}
                      </td>
                      <td className="p-2">
                        {k.source}
                        <p>
                          {k.researched_at} · {k.verification}
                        </p>
                      </td>
                      <td className="p-2">
                        {k.competitor || "—"}
                        <p>{k.opportunity || "No opportunity recorded"}</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-muted-foreground">
            No keywords match. Save a research campaign or import sourced research in Keyword
            Research.
          </p>
        )}
        <div className="mt-4 flex justify-between">
          <Button
            variant="outline"
            disabled={page === 0}
            onClick={() => void update("keywordPage", page - 1)}
          >
            Previous keyword page
          </Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button
            variant="outline"
            disabled={(page + 1) * 50 >= data.total}
            onClick={() => void update("keywordPage", page + 1)}
          >
            Next keyword page
          </Button>
        </div>
      </SeoPanel>
      {active && (
        <KeywordDetail
          key={`${active.id}:${active.version}`}
          keyword={active}
          clusters={data.clusters}
          busy={mutation.isPending}
          onSave={run}
          onClose={() => setActive(null)}
          scope={scope}
        />
      )}
      <SeoPanel
        title="Research activity and revision history"
        description="Latest 50 immutable changes in this campaign scope."
      >
        {data.history.length ? (
          <ul className="divide-y text-sm">
            {data.history.map((h) => (
              <li key={h.id} className="py-3">
                <p>
                  <History className="mr-2 inline size-3" />
                  {h.action} · v{h.version} · {h.created_at}
                </p>
                <p className="text-muted-foreground">{h.reason}</p>
                <details>
                  <summary>Evidence snapshot and reviewer</summary>
                  <p>Actor: {h.actor}</p>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">
                    {h.snapshot}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No keyword research activity yet.</p>
        )}
      </SeoPanel>
    </div>
  );
}
function ResearchForm({ onCreated }: { onCreated: (id: string) => void }) {
  const create = useServerFn(startKeywordCampaign);
  const client = useQueryClient();
  const [country, setCountry] = useState("IN");
  const [language, setLanguage] = useState("en");
  const [intent, setIntent] = useState("informational");
  const [discovery, setDiscovery] = useState("related");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof create>[0]) => create(input),
    onSuccess: async (c) => {
      await client.invalidateQueries({ queryKey: ["seo"] });
      onCreated(c.id);
    },
  });
  return (
    <SeoPanel
      title="Keyword Research"
      description="Save a resumable seven-agent campaign. Agent 02 researches, 03 analyses competitors, 04 maps URLs, 05/07 use approved assignments, and Agent 01 reviews."
    >
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            mutation.mutate({
              data: {
                name: String(f.get("name")),
                seed_keywords: String(f.get("seeds"))
                  .split(/[\n,]/)
                  .map((v) => v.trim())
                  .filter(Boolean),
                competitors: String(f.get("competitors"))
                  .split(/[\n,]/)
                  .map((v) => v.trim())
                  .filter(Boolean),
                country: z.enum(["IN", "PK", "US", "GB", "CA", "AU"]).parse(country),
                language,
                intent: z.enum(intents).parse(intent),
                discovery: z.enum(discoveries).parse(discovery),
              },
            });
          } catch (err) {
            setError(errorText(err));
          }
        }}
      >
        <FormInput name="name" label="Campaign name" />
        <FormInput name="seeds" label="Seed keywords (comma separated)" />
        <KeywordSelect
          label="Target country"
          value={country}
          options={SEO_COUNTRIES.map((c) => ({ value: c.code, label: c.label }))}
          onChange={setCountry}
        />
        <KeywordSelect
          label="Target language"
          value={language}
          options={SEO_LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
          onChange={setLanguage}
        />
        <KeywordSelect
          label="Search intent"
          value={intent}
          options={opts(intents)}
          onChange={setIntent}
        />
        <KeywordSelect
          label="Discovery type"
          value={discovery}
          options={opts(discoveries)}
          onChange={setDiscovery}
        />
        <FormInput
          name="competitors"
          label="Competitor domains (comma separated)"
          required={false}
        />
        <Button className="self-end" disabled={mutation.isPending}>
          Save research campaign
        </Button>
        {(error || mutation.isError) && (
          <SeoNotice tone="error">{error || errorText(mutation.error)}</SeoNotice>
        )}
      </form>
    </SeoPanel>
  );
}
function FormInput({
  name,
  label,
  required = true,
  type = "text",
}: {
  name: string;
  label: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <SeoField htmlFor={`kw-${name}`} label={label}>
      <Input id={`kw-${name}`} name={name} type={type} required={required} />
    </SeoField>
  );
}
function ResearchTasks({
  scope,
  campaign,
  enabled,
  onImport,
}: {
  scope: SeoScope;
  campaign: string;
  enabled: boolean;
  onImport: (items: {
    keywords: z.infer<typeof keywordInput>[];
    task_id: string;
    task_version: number;
  }) => void;
}) {
  const load = useServerFn(getKeywordTasks);
  const execute = useServerFn(runStudioAgent);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...scope, "keyword-tasks", campaign],
    queryFn: () => load({ data: { campaign } }),
    retry: false,
  });
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof execute>[0]) => execute(input),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["seo"] });
    },
  });
  return (
    <SeoPanel
      title="Saved specialist assignments"
      description="Explicitly start a run only after owner activation. Existing review and dependency gates remain authoritative."
    >
      {query.isPending ? (
        <p>Loading assignments…</p>
      ) : query.isError ? (
        <SeoNotice tone="error">{errorText(query.error)}</SeoNotice>
      ) : (
        query.data.map((t) => (
          <article
            key={t.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b py-3"
          >
            <div className="min-w-0">
              <p className="font-medium">
                Agent {String(t.agent).padStart(2, "0")} · {t.status} · v{t.version}
              </p>
              <p className="text-xs text-muted-foreground">{t.id}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[2, 3].includes(t.agent) && (
                <>
                  <Button
                    variant="outline"
                    disabled={
                      !enabled ||
                      mutation.isPending ||
                      !["Not Started", "Assigned", "In Progress", "Revision Required"].includes(
                        t.status,
                      )
                    }
                    onClick={() =>
                      mutation.mutate({
                        data: { task_id: t.id, version: t.version, run_id: crypto.randomUUID() },
                      })
                    }
                  >
                    Run Agent {String(t.agent).padStart(2, "0")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!t.deliverable}
                    onClick={() => {
                      try {
                        onImport({
                          keywords: parseKeywordDeliverable(t.deliverable),
                          task_id: t.id,
                          task_version: t.version,
                        });
                      } catch {
                        setError(
                          "The saved deliverable is not a keyword JSON array. Use the sourced import form or ask the specialist to return the required format.",
                        );
                      }
                    }}
                  >
                    Import Agent {String(t.agent).padStart(2, "0")} deliverable
                  </Button>
                </>
              )}
              <Button asChild variant="outline">
                <Link
                  to="/admin/$section"
                  params={{ section: "seo-studio" }}
                  search={{ campaign, studioTab: "tasks" }}
                >
                  Open Studio review
                </Link>
              </Button>
            </div>
          </article>
        ))
      )}
      {(error || mutation.isError) && (
        <SeoNotice tone="error">{error || errorText(mutation.error)}</SeoNotice>
      )}
    </SeoPanel>
  );
}
function KeywordImport({
  campaign,
  busy,
  onSave,
}: {
  campaign: string | null;
  busy: boolean;
  onSave: (data: unknown) => void;
}) {
  const [intent, setIntent] = useState("informational");
  const [priority, setPriority] = useState("P2");
  const [error, setError] = useState("");
  return (
    <SeoPanel
      title="Save sourced keyword research"
      description="No metrics are filled automatically. Bulk JSON can include provider-reported values or labelled estimates with provider, source URL and date."
    >
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            const bulk = String(f.get("bulk") || "").trim();
            const keywords = bulk
              ? parseKeywordDeliverable(bulk)
              : [
                  keywordInput.parse({
                    keyword: f.get("keyword"),
                    intent,
                    topic: f.get("topic"),
                    audience: f.get("audience"),
                    priority,
                    source: "Administrator-supplied research",
                    researched_at: f.get("date"),
                    competitor: String(f.get("competitor") || ""),
                    opportunity: String(f.get("opportunity") || ""),
                    evidence: [
                      { url: f.get("source"), retrieved_at: f.get("date"), note: f.get("note") },
                    ],
                  }),
                ];
            onSave({
              action: "import",
              data: { campaign_id: campaign, reason: String(f.get("reason")), keywords },
            });
          } catch (err) {
            setError(errorText(err));
          }
        }}
      >
        <FormInput name="keyword" label="Keyword" required={false} />
        <FormInput name="topic" label="Search topic" required={false} />
        <FormInput name="audience" label="Target audience" required={false} />
        <KeywordSelect
          label="Keyword intent"
          value={intent}
          options={opts(intents)}
          onChange={setIntent}
        />
        <KeywordSelect
          label="Keyword priority"
          value={priority}
          options={opts(["P0", "P1", "P2", "P3"])}
          onChange={setPriority}
        />
        <FormInput name="date" label="Research date" type="date" required={false} />
        <FormInput name="source" label="Public source URL" required={false} />
        <FormInput name="note" label="Evidence note" required={false} />
        <FormInput name="competitor" label="Competitor domain" required={false} />
        <FormInput name="opportunity" label="Opportunity or content gap" required={false} />
        <div className="md:col-span-2">
          <SeoField htmlFor="kw-bulk" label="Bulk keyword JSON (optional)">
            <Textarea id="kw-bulk" name="bulk" rows={5} />
          </SeoField>
          <details className="mt-2 text-xs text-muted-foreground">
            <summary>Required JSON fields</summary>
            <p>
              Array of keyword, intent, discovery, topic, audience, priority, metrics, evidence
              [url, retrieved_at, note], source, researched_at, competitor, opportunity. Leave
              metrics empty when unavailable. Metric values require classification, provider,
              source_url and date.
            </p>
          </details>
        </div>
        <FormInput name="reason" label="Research save reason" />
        <Button className="self-end" disabled={!campaign || busy}>
          Save keyword research
        </Button>
        {!campaign && (
          <p className="text-sm text-muted-foreground">Select or save a campaign first.</p>
        )}
        {error && <SeoNotice tone="error">{error}</SeoNotice>}
      </form>
    </SeoPanel>
  );
}
function ClusterForm({
  campaign,
  busy,
  onSave,
}: {
  campaign: string | null;
  busy: boolean;
  onSave: (data: unknown) => void;
}) {
  const [intent, setIntent] = useState("informational");
  const [contentType, setContentType] = useState("landing_page");
  const [priority, setPriority] = useState("P2");
  return (
    <SeoPanel
      title="Create keyword cluster"
      description="Define a semantic topic and audience, then assign approved matching keywords below."
    >
      <form
        className="grid gap-3 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          onSave({
            action: "cluster",
            data: {
              campaign_id: campaign,
              name: f.get("cluster-name"),
              primary_keyword: f.get("primary"),
              topic: f.get("cluster-topic"),
              audience: f.get("cluster-audience"),
              intent,
              content_type: contentType,
              recommended_url: String(f.get("recommend-url") || ""),
              priority,
              reason: f.get("cluster-reason"),
            },
          });
        }}
      >
        <FormInput name="cluster-name" label="Cluster name" />
        <FormInput name="primary" label="Primary keyword" />
        <FormInput name="cluster-topic" label="Cluster topic" />
        <FormInput name="cluster-audience" label="Cluster audience" />
        <KeywordSelect
          label="Cluster intent"
          value={intent}
          options={opts(intents)}
          onChange={setIntent}
        />
        <KeywordSelect
          label="Recommended content type"
          value={contentType}
          options={opts(["landing_page", "blog_post", "guide"])}
          onChange={setContentType}
        />
        <KeywordSelect
          label="Cluster priority"
          value={priority}
          options={opts(["P0", "P1", "P2", "P3"])}
          onChange={setPriority}
        />
        <FormInput name="recommend-url" label="Recommended target URL" required={false} />
        <FormInput name="cluster-reason" label="Semantic grouping reason" />
        <Button className="self-end" disabled={!campaign || busy}>
          Save keyword cluster
        </Button>
      </form>
    </SeoPanel>
  );
}
function KeywordDetail({
  keyword: k,
  clusters,
  busy,
  onSave,
  onClose,
  scope,
}: {
  keyword: Keyword;
  clusters: Array<{ id: string; name: string }>;
  busy: boolean;
  onSave: (data: unknown) => void;
  onClose: () => void;
  scope: SeoScope;
}) {
  const [revision, setRevision] = useState(JSON.stringify(keywordInput.parse(k), null, 2));
  const [reason, setReason] = useState("");
  const [verification, setVerification] = useState("unverified");
  const [target, setTarget] = useState("");
  const [cluster, setCluster] = useState("");
  const [role, setRole] = useState("secondary");
  const [engine, setEngine] = useState("Google");
  const [device, setDevice] = useState("desktop");
  const contextFn = useServerFn(getSeoEditorContext);
  const context = useQuery({
    queryKey: [...scope, "keyword-targets"],
    queryFn: () => contextFn(),
    retry: false,
  });
  const ref = { campaign_id: k.campaign_id, id: k.id, version: k.version, reason };
  return (
    <SeoPanel
      title={`Keyword: ${k.keyword}`}
      description={`Revision ${k.version} · ${k.status} · ${k.country}/${k.language}`}
      action={
        <Button variant="ghost" onClick={onClose}>
          Close keyword
        </Button>
      }
    >
      <div className="space-y-4">
        <ul className="space-y-2 text-sm">
          {k.evidence.map((e, i) => (
            <li key={i}>
              <a href={e.url} className="text-primary underline" target="_blank" rel="noreferrer">
                {e.url}
              </a>{" "}
              · {e.retrieved_at}
              <p>{e.note}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm">Latest review: {k.review_reason || "Not reviewed"}</p>
        <SeoField label="Decision or change reason" htmlFor="kw-decision-reason">
          <Input
            id="kw-decision-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </SeoField>
        <KeywordSelect
          label="Verification classification"
          value={verification}
          options={opts(["unverified", "provider-reported", "verified"])}
          onChange={setVerification}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy || !reason || !["draft", "rejected"].includes(k.status)}
            onClick={() => onSave({ action: "submit", data: ref })}
          >
            Submit for Agent 01 review
          </Button>
          <Button
            disabled={busy || !reason || k.status !== "in_review"}
            onClick={() =>
              onSave({
                action: "review",
                data: { ...ref, decision: "approved", reviewer_agent: 1, verification },
              })
            }
          >
            <ShieldCheck className="size-4" /> Agent 01 approve version
          </Button>
          <Button
            variant="outline"
            disabled={busy || !reason || k.status !== "in_review"}
            onClick={() =>
              onSave({
                action: "review",
                data: {
                  ...ref,
                  decision: "rejected",
                  reviewer_agent: 1,
                  verification: "unverified",
                },
              })
            }
          >
            Agent 01 reject version
          </Button>
        </div>
        <details>
          <summary className="cursor-pointer font-medium">Revise research evidence</summary>
          <p className="my-2 text-sm text-muted-foreground">
            Saving creates a new draft version, clears previous approvals and mappings, and
            preserves history. For newly measured metrics, save new sourced research instead.
          </p>
          <Textarea
            aria-label="Keyword revision JSON"
            rows={8}
            value={revision}
            onChange={(e) => setRevision(e.target.value)}
          />
          <Button
            className="mt-2"
            variant="outline"
            disabled={busy || !reason || Object.keys(k.metrics).length > 0}
            onClick={() => {
              try {
                onSave({ action: "revise", data: { ...ref, keyword: JSON.parse(revision) } });
              } catch {
                onSave({ action: "revise", data: { ...ref, keyword: null } });
              }
            }}
          >
            Save new keyword revision
          </Button>
        </details>
        <div className="grid gap-3 md:grid-cols-2">
          <KeywordSelect
            label="Assigned target URL"
            value={target}
            options={[
              { value: "", label: "Choose existing destination" },
              ...["/", "/chatroom", "/games", "/blog"].map((v) => ({ value: v, label: v })),
              ...(context.data?.index.contents
                .filter((c) => c.status !== "archived")
                .map((c) => ({
                  value: c.id,
                  label: `${seoContentPath(c.contentType, c.slug)} · CMS ${c.status}`,
                })) ?? []),
            ]}
            onChange={setTarget}
          />
          <Button
            className="self-end"
            disabled={busy || !reason || !target || k.status !== "approved"}
            onClick={() => {
              const c = context.data?.index.contents.find((c) => c.id === target);
              onSave({
                action: "map",
                data: {
                  ...ref,
                  target_url: c ? seoContentPath(c.contentType, c.slug) : target,
                  ...(c ? { cms_content_id: c.id } : {}),
                },
              });
            }}
          >
            <Target className="size-4" /> Save keyword mapping
          </Button>
          <KeywordSelect
            label="Assign cluster"
            value={cluster}
            options={[
              { value: "", label: "Choose cluster" },
              ...clusters.map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={setCluster}
          />
          <KeywordSelect
            label="Cluster keyword role"
            value={role}
            options={opts(["primary", "secondary", "supporting", "question"])}
            onChange={setRole}
          />
          <Button
            variant="outline"
            disabled={busy || !reason || !cluster || k.status !== "approved"}
            onClick={() =>
              onSave({
                action: "assign_cluster",
                data: { ...ref, cluster_id: cluster, cluster_role: role },
              })
            }
          >
            <Layers className="size-4" /> Assign approved keyword
          </Button>
        </div>
        <details>
          <summary className="cursor-pointer font-medium">
            Add a verified ranking observation
          </summary>
          <form
            className="mt-3 grid gap-3 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              onSave({
                action: "ranking",
                data: {
                  ...ref,
                  engine,
                  device,
                  position: Number(f.get("position")),
                  observed_at: f.get("observed"),
                  provider: f.get("provider"),
                  source_url: f.get("rank-source"),
                  evidence: f.get("rank-evidence"),
                },
              });
            }}
          >
            <KeywordSelect
              label="Search engine"
              value={engine}
              options={opts(["Google", "Bing"])}
              onChange={setEngine}
            />
            <KeywordSelect
              label="Device"
              value={device}
              options={opts(["desktop", "mobile"])}
              onChange={setDevice}
            />
            <FormInput name="position" label="Verified position" type="number" />
            <FormInput name="observed" label="Observation date" type="date" />
            <FormInput name="provider" label="Ranking data provider" />
            <FormInput name="rank-source" label="Ranking source URL" />
            <FormInput name="rank-evidence" label="Ranking verification evidence" />
            <Button
              className="self-end"
              disabled={busy || !reason || k.status !== "approved" || !k.target_url}
            >
              Save ranking observation
            </Button>
          </form>
        </details>
      </div>
    </SeoPanel>
  );
}
export function KeywordDashboard({ scope }: { scope: SeoScope }) {
  const load = useServerFn(getKeywords);
  const query = useQuery({
    queryKey: [...scope, "keyword-dashboard"],
    queryFn: () =>
      load({
        data: {
          campaign: null,
          search: "",
          status: "",
          page: 0,
          intent: "",
          priority: "",
          country: "",
          sort: "newest",
          section: "",
        },
      }),
    retry: false,
  });
  if (query.isPending) return <p role="status">Loading keyword counts…</p>;
  if (query.isError) return <SeoNotice tone="error">Keyword counts could not load.</SeoNotice>;
  const d = query.data;
  return (
    <SeoPanel
      title="Keyword intelligence"
      description="Counts from saved records. No estimated activity or fabricated rankings."
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries({
          "Total researched keywords": d.counts.researched,
          "Approved keywords": d.counts.approved,
          "High-priority keywords": d.counts.highPriority,
          "Unmapped keywords": d.counts.unmapped,
          "Keyword clusters": d.counts.clusters,
          "Keyword opportunities": d.counts.opportunities,
          "Keywords awaiting review": d.counts.awaitingReview,
          "Ranking observations": d.counts.rankings,
        }).map(([label, n]) => (
          <AdminStatCard
            key={label}
            label={label}
            value={String(n)}
            icon={<Search className="size-4" />}
            note="Saved records"
          />
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Latest activity: {d.history[0]?.created_at ?? "No saved research yet"}. Cluster and
        observation lists show up to 100 latest records.
      </p>
    </SeoPanel>
  );
}
