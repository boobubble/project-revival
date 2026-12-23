import { csv } from "@/lib/seo-studio/export";
import { keywordInput, type Keyword } from "./keywords.schemas";
import { z } from "zod";
export const KEYWORD_SECTIONS = [
  { section: "keyword-research", label: "Keyword Research" },
  { section: "keyword-bank", label: "Keyword Bank" },
  { section: "keyword-clusters", label: "Keyword Clusters" },
  { section: "competitor-keywords", label: "Competitor Keywords" },
  { section: "keyword-mapping", label: "Keyword-to-URL Mapping" },
  { section: "ranking-tracker", label: "Ranking Tracker" },
  { section: "keyword-opportunities", label: "Keyword Opportunities" },
] as const;
export function metricText(k: Keyword, key: keyof Keyword["metrics"]) {
  const m = k.metrics[key];
  if (!m) return "Unavailable";
  const value = Array.isArray(m.value) ? m.value.join(", ") : String(m.value);
  return `${value} · ${m.classification === "estimate" ? "Estimate" : "Provider-reported"} (${m.provider}, ${m.date})`;
}
export function keywordsCsv(rows: Keyword[]) {
  return csv(
    rows.map((k) => ({
      Keyword: k.keyword,
      Country: k.country,
      Language: k.language,
      Volume: metricText(k, "volume"),
      Difficulty: metricText(k, "difficulty"),
      CPC: metricText(k, "cpc"),
      Competition: metricText(k, "competition"),
      "SERP features": metricText(k, "serp_features"),
      Intent: k.intent,
      Priority: k.priority,
      "Target URL": k.target_url || "Unmapped",
      Source: k.source,
      "Research date": k.researched_at,
      Verification: k.verification,
      Status: k.status,
      Version: k.version,
      Evidence: JSON.stringify(k.evidence),
    })),
  );
}
export function parseKeywordDeliverable(text: string) {
  return z
    .array(keywordInput)
    .min(1)
    .max(100)
    .parse(JSON.parse(text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "")));
}
export function ownershipWarnings(rows: Keyword[]) {
  return rows
    .filter(
      (k) =>
        k.target_url &&
        rows.some(
          (o) =>
            o.id !== k.id &&
            o.keyword.toLowerCase() === k.keyword.toLowerCase() &&
            o.country === k.country &&
            o.language === k.language &&
            o.target_url &&
            o.target_url !== k.target_url,
        ),
    )
    .map((k) => k.id);
}
/** Compare only saved keyword evidence; this never infers live competitor rankings. */
export function competitorComparison(competitors: Keyword[], bank: Keyword[]) {
  return competitors.map((k) => {
    const own = bank.filter(
      (o) => !o.competitor && o.country === k.country && o.language === k.language,
    );
    const shared = own.find((o) => o.keyword.toLocaleLowerCase() === k.keyword.toLocaleLowerCase());
    const topic = own.filter((o) => o.topic.toLocaleLowerCase() === k.topic.toLocaleLowerCase());
    return {
      id: k.id,
      keyword: k.keyword,
      competitor: k.competitor,
      shared: Boolean(shared),
      gap: !shared,
      contentGap: topic.length === 0,
      intentDifference: topic.length > 0 && !topic.some((o) => o.intent === k.intent),
      suggestedUrl:
        shared?.target_url ||
        topic.find((o) => o.intent === k.intent && o.target_url)?.target_url ||
        "Not assigned",
    };
  });
}
