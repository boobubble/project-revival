import { useState } from "react";
import {
  ChevronRight,
  Copy,
  Crown,
  Download,
  FileText,
  LayoutTemplate,
  Loader2,
  PenLine,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/* ------------------------------------------------------------------ */
/*  Mock data — replaced by the real agent pipeline (Agents 02–07)    */
/*  once the backend server functions are wired up.                    */
/* ------------------------------------------------------------------ */

type AgentStatus = "done" | "running" | "pending";

const AGENTS: Array<{
  id: number;
  name: string;
  role: string;
  icon: typeof Search;
  status: AgentStatus;
  note: string;
}> = [
  { id: 1, name: "SEO Director", role: "Strategy · Approval · Reporting", icon: Crown, status: "done", note: "Campaign brief locked" },
  { id: 2, name: "Keyword Researcher", role: "Search demand & intent", icon: Search, status: "done", note: "64 keywords clustered" },
  { id: 3, name: "Competitor Analyst", role: "Market intelligence", icon: Users, status: "done", note: "3 competitors profiled" },
  { id: 4, name: "SEO Architect", role: "URLs & site structure", icon: LayoutTemplate, status: "done", note: "14-page map drafted" },
  { id: 5, name: "Content Strategist", role: "Content planning", icon: FileText, status: "done", note: "4 blog + 4 static planned" },
  { id: 6, name: "Technical Auditor", role: "Technical quality", icon: ShieldCheck, status: "pending", note: "Waiting on drafts" },
  { id: 7, name: "SEO Content Writer", role: "Content production", icon: PenLine, status: "running", note: "2 of 4 pages done" },
];

type TabKey = "keywords" | "competitors" | "content" | "drafts" | "audit";

const TABS: Array<{ key: TabKey; label: string; count: number }> = [
  { key: "keywords", label: "Keywords", count: 64 },
  { key: "competitors", label: "Competitors", count: 3 },
  { key: "content", label: "Content Plan", count: 8 },
  { key: "drafts", label: "Drafts", count: 4 },
  { key: "audit", label: "Audit", count: 5 },
];

const KEYWORDS = [
  { term: "yaarzo", intent: "Brand", volume: "—", priority: "High", target: "/home" },
  { term: "yaarzo chat app", intent: "Brand", volume: "1.2K/mo", priority: "High", target: "/home" },
  { term: "private group chat rooms", intent: "Commercial", volume: "8.1K/mo", priority: "High", target: "/rooms" },
  { term: "voice rooms for groups", intent: "Commercial", volume: "5.4K/mo", priority: "Medium", target: "/rooms" },
  { term: "yaarzo poetry shayari", intent: "Informational", volume: "2.1K/mo", priority: "Medium", target: "/social/poetry" },
  { term: "online ludo with friends", intent: "Transactional", volume: "9.9K/mo", priority: "High", target: "/games" },
];

const COMPETITORS = [
  {
    name: "VibeChat",
    url: "vibechat.example",
    strong: "Strong real-time voice rooms, big Android install base.",
    weak: "No poetry community, no competitions, clunky on desktop.",
    gap: "Poetry + competitions combo is unclaimed — Yaarzo owns this.",
  },
  {
    name: "ChatterBox",
    url: "chatterbox.example",
    strong: "Mini games and e-sports lobbies.",
    weak: "Dated UI, weak security posture, no premium tier.",
    gap: "Games + premium XP ladder beats them on polish.",
  },
  {
    name: "TalkSphere",
    url: "talksphere.example",
    strong: "Privacy-first positioning, EU focus.",
    weak: "No India/regional focus, no community features.",
    gap: "Regional shayari + confessions content is a clean opening.",
  },
];

const CONTENT_PLAN = [
  { type: "Static", title: "About Yaarzo", url: "/about", keyword: "yaarzo", status: "Planned" },
  { type: "Static", title: "Safety & Privacy Center", url: "/safety", keyword: "yaarzo privacy", status: "Planned" },
  { type: "Static", title: "Mini Games Hub", url: "/games", keyword: "online ludo with friends", status: "Planned" },
  { type: "Static", title: "Premium Explained", url: "/premium", keyword: "yaarzo premium", status: "Planned" },
  { type: "Blog", title: "How to start a group chat people actually use", url: "/blog/start-group-chat", keyword: "private group chat rooms", status: "Planned" },
  { type: "Blog", title: "Ludo with friends: rules, room setup, scoring", url: "/blog/ludo-with-friends", keyword: "online ludo with friends", status: "Planned" },
  { type: "Blog", title: "Shayari culture, from harsid to digital yaarzo", url: "/blog/shayari-culture", keyword: "yaarzo poetry shayari", status: "Planned" },
  { type: "Blog", title: "Is your chat room private? A checklist", url: "/blog/chat-privacy-checklist", keyword: "yaarzo privacy", status: "Planned" },
];

const DRAFTS = [
  {
    title: "How to start a group chat people actually use",
    words: 1420,
    keyword: "private group chat rooms",
    status: "Done",
    excerpt:
      "A group chat dies the day the second message goes unanswered. The fix is boring: three rules, one purpose, and a name that makes people want to be in it. Here is how to build a room that survives past week one…",
  },
  {
    title: "Ludo with friends: rules, room setup, scoring",
    words: 980,
    keyword: "online ludo with friends",
    status: "Done",
    excerpt:
      "Ludo is the game everyone knows and everyone argues about. From first-roll strategy to token-blocking, this is the room setup guide for playing Yaarzo Ludo without ending the friendship…",
  },
  {
    title: "Shayari culture, from harsid to digital yaarzo",
    words: 0,
    keyword: "yaarzo poetry shayari",
    status: "Writing…",
    excerpt: "",
  },
  {
    title: "Is your chat room private? A checklist",
    words: 0,
    keyword: "yaarzo privacy",
    status: "Queued",
    excerpt: "",
  },
];

const AUDIT_FINDINGS = [
  { severity: "High", page: "/games", finding: "No meta description — Google writes its own snippets." },
  { severity: "High", page: "/feed", finding: "Mobile LCP 4.2s; feed hero image not preloaded." },
  { severity: "Medium", page: "/blog/*", finding: "JSON-LD Article schema missing on all posts." },
  { severity: "Medium", page: "/social/*", finding: "Duplicate H1 between tabs on the same URL." },
  { severity: "Low", page: "/blog/old-post", finding: "404 returning 200 — soft redirect needed." },
];

const SEVERITY_TONE: Record<string, string> = {
  High: "bg-alert/15 text-alert",
  Medium: "bg-amber/15 text-amber",
  Low: "bg-secondary text-muted-foreground",
};

/* ------------------------------------------------------------------ */

const statusChip = (status: AgentStatus) => {
  if (status === "done")
    return <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[9px] font-bold text-success">Done</span>;
  if (status === "running")
    return <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-bold text-primary"><Loader2 className="size-3 animate-spin" /> Running</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[9px] font-bold text-muted-foreground">Queued</span>;
};

export function SeoStudio() {
  const [tab, setTab] = useState<TabKey>("keywords");
  const [campaignName, setCampaignName] = useState("Yaarzo — Q3 Search Growth");
  const [newOpen, setNewOpen] = useState(false);
  const [niche, setNiche] = useState("");
  const [siteUrl, setSiteUrl] = useState("");

  const doneAgents = AGENTS.filter((a) => a.status === "done").length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-3 sm:p-5">
      {/* Campaign header */}
      <div className="seo-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">SEO Studio · Campaign</p>
          <h2 className="font-display truncate text-lg font-extrabold text-foreground">{campaignName}</h2>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            7-agent pipeline · static pages + blog · GPT/Claude powered
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[9px] font-bold text-primary">
            {doneAgents}/7 agents complete
          </span>
          <Button size="sm" className="h-8 gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 px-3 text-[11px] font-bold text-white" onClick={() => setNewOpen(true)}>
            <Sparkles className="size-3.5" /> New Campaign
          </Button>
        </div>
      </div>

      {/* Agent pipeline */}
      <div className="seo-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Agent Pipeline</span>
          <span className="text-[9px] text-muted-foreground">Agent 01 coordinates 02–07</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {AGENTS.map((agent, i) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.id}
                className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
                  agent.status === "running" ? "border-primary/40 bg-primary/8" : "border-border bg-background/40"
                }`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-lg ${
                    agent.status === "done"
                      ? "bg-success/15 text-success"
                      : agent.status === "running"
                        ? "bg-primary/15 text-primary"
                        : "bg-secondary text-muted-foreground"
                  }`}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-foreground">
                    <span className="mr-1.5 text-[9px] font-extrabold text-muted-foreground">A{String(agent.id).padStart(2, "0")}</span>
                    {agent.name}
                    <span className="ml-2 text-[9px] font-semibold text-muted-foreground">{agent.role}</span>
                  </p>
                  <p className="truncate text-[9px] text-muted-foreground">{agent.note}</p>
                </div>
                {statusChip(agent.status)}
                {i < AGENTS.length - 1 ? null : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-none">
        {TABS.map((t) => (
          <Button
            key={t.key}
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => setTab(t.key)}
            className={`h-8 shrink-0 gap-1.5 rounded-lg px-3 text-[11px] font-bold ${
              tab === t.key ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
            <span className={`rounded-full px-1.5 text-[9px] ${tab === t.key ? "bg-primary/20" : "bg-secondary"}`}>{t.count}</span>
          </Button>
        ))}
      </div>

      {/* Tab panels */}
      {tab === "keywords" ? (
        <div className="seo-card overflow-hidden">
          <p className="border-b border-border px-3.5 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Agent 02 · Top keyword clusters
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[9px] font-bold uppercase text-muted-foreground">
                  <th className="px-3.5 py-2">Keyword</th>
                  <th className="px-2 py-2">Intent</th>
                  <th className="px-2 py-2">Est. Volume</th>
                  <th className="px-2 py-2">Priority</th>
                  <th className="px-2 py-2">Targets</th>
                </tr>
              </thead>
              <tbody>
                {KEYWORDS.map((k) => (
                  <tr key={k.term} className="border-t border-border/60">
                    <td className="px-3.5 py-2 text-[11px] font-bold text-foreground">{k.term}</td>
                    <td className="px-2 py-2 text-[10px] text-muted-foreground">{k.intent}</td>
                    <td className="px-2 py-2 text-[10px] text-muted-foreground">{k.volume}</td>
                    <td className="px-2 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${k.priority === "High" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
                        {k.priority}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-mono text-[10px] text-cyan">{k.target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "competitors" ? (
        <div className="flex flex-col gap-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Agent 03 · Market intelligence</p>
          {COMPETITORS.map((c) => (
            <div key={c.name} className="seo-card space-y-1.5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-extrabold text-foreground">{c.name}</p>
                <span className="font-mono text-[9px] text-muted-foreground">{c.url}</span>
              </div>
              <p className="text-[10px] leading-4 text-muted-foreground"><span className="font-bold text-success">Strong:</span> {c.strong}</p>
              <p className="text-[10px] leading-4 text-muted-foreground"><span className="font-bold text-alert">Weak:</span> {c.weak}</p>
              <p className="rounded-lg border border-primary/30 bg-primary/8 px-2.5 py-1.5 text-[10px] leading-4 text-primary"><span className="font-bold">Gap:</span> {c.gap}</p>
            </div>
          ))}
        </div>
      ) : null}

      {tab === "content" ? (
        <div className="seo-card overflow-hidden">
          <p className="border-b border-border px-3.5 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Agents 04 + 05 · Page map (static + blog)
          </p>
          <div className="divide-y divide-border/60">
            {CONTENT_PLAN.map((item) => (
              <div key={item.url} className="flex items-center gap-2.5 px-3.5 py-2.5">
                <span className={`rounded-md px-2 py-0.5 text-[9px] font-bold ${item.type === "Static" ? "bg-cyan/15 text-cyan" : "bg-accent/20 text-accent-foreground"}`}>
                  {item.type}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-foreground">{item.title}</p>
                  <p className="font-mono text-[9px] text-muted-foreground">{item.url} · targets “{item.keyword}”</p>
                </div>
                <span className="shrink-0 text-[9px] font-bold text-muted-foreground">{item.status}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "drafts" ? (
        <div className="flex flex-col gap-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Agent 07 · Generated content</p>
          {DRAFTS.map((d) => (
            <div key={d.title} className="seo-card space-y-1.5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-[12px] font-extrabold text-foreground">{d.title}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                  d.status === "Done" ? "bg-success/15 text-success" : d.status === "Writing…" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"
                }`}>
                  {d.status}
                </span>
              </div>
              <p className="text-[9px] text-muted-foreground">Target: “{d.keyword}” · {d.words > 0 ? `${d.words} words` : "not started"}</p>
              {d.excerpt ? <p className="rounded-lg bg-background/60 px-2.5 py-2 text-[10px] leading-5 text-muted-foreground">{d.excerpt}</p> : null}
              {d.status === "Done" ? (
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm" type="button" className="h-7 gap-1.5 rounded-lg px-2.5 text-[10px] font-bold">
                    <Copy className="size-3" /> Copy Markdown
                  </Button>
                  <Button variant="outline" size="sm" type="button" className="h-7 gap-1.5 rounded-lg px-2.5 text-[10px] font-bold">
                    <Download className="size-3" /> Download
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {tab === "audit" ? (
        <div className="seo-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Agent 06 · Technical audit</p>
            <span className="text-[9px] text-muted-foreground">2 High · 2 Medium · 1 Low</span>
          </div>
          <div className="divide-y divide-border/60">
            {AUDIT_FINDINGS.map((f) => (
              <div key={`${f.page}-${f.finding}`} className="flex items-start gap-2.5 px-3.5 py-2.5">
                <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${SEVERITY_TONE[f.severity] ?? "bg-secondary"}`}>
                  {f.severity}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-foreground">{f.finding}</p>
                  <p className="font-mono text-[9px] text-muted-foreground">{f.page}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* New campaign dialog */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm">New SEO campaign</DialogTitle>
            <DialogDescription className="text-[11px]">
              The Director briefs Agents 02–07 from these inputs.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (niche.trim()) setCampaignName(`${niche.trim()} — ${new Date().toLocaleDateString("en", { month: "short", year: "numeric" })}`);
              setNewOpen(false);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="seo-niche" className="text-[10px] font-bold">Niche / topic</Label>
              <Input id="seo-niche" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="e.g. Yaarzo community chat growth" className="h-9 text-[11px]" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="seo-url" className="text-[10px] font-bold">Site URL</Label>
              <Input id="seo-url" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="https://yaarzo.app" className="h-9 text-[11px]" />
            </div>
            <Button type="submit" className="w-full gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 text-white" disabled={!niche.trim()}>
              <Sparkles className="size-3.5" /> Brief the Director
              <ChevronRight className="size-3.5" />
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <p className="pb-2 text-center text-[9px] text-muted-foreground">
        Pipeline runs server-side once the agent backend is connected · outputs ship as static files + blog Markdown
      </p>
    </div>
  );
}
