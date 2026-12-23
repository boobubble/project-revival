import { z } from "zod";
import { requireSeoAdmin, seoRpc, type SeoClient } from "./seo.server";
import { keywordSnapshot, keywordQuery, keywordCommand, researchInput } from "./keywords.schemas";
import { campaignSchema, taskSchema } from "@/lib/seo-studio/schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
export async function loadKeywords(client: SeoClient, input: z.infer<typeof keywordQuery>) {
  await requireSeoAdmin(client);
  return seoRpc(
    client,
    "seo_keyword_snapshot",
    {
      _campaign: input.campaign,
      _search: input.search,
      _status: input.status,
      _page: input.page,
      _intent: input.intent,
      _priority: input.priority,
      _country: input.country,
      _sort: input.sort,
      _section: input.section,
    },
    keywordSnapshot,
  );
}
export async function commandKeywords(client: SeoClient, input: z.infer<typeof keywordCommand>) {
  await requireSeoAdmin(client);
  const { data, error } = await client.rpc("seo_keyword_command", {
    _action: input.action,
    _data: JSON.parse(JSON.stringify(input.data)),
  });
  if (error) {
    const messages: Record<string, string> = {
      keyword_stale_version: "A newer version exists. Refresh before making this decision.",
      keyword_task_approval_required: "Agent 01 must approve the exact Studio task version first.",
      keyword_cannibalization: "This keyword already belongs to another URL in this market.",
      keyword_unrelated_cluster: "The cluster must match topic, audience and intent.",
      keyword_target_invalid: "Choose an existing Yaarzo page or CMS record.",
      keyword_director_review_required: "Submit this version for Agent 01 review first.",
      keyword_approved_required: "Approve this keyword before mapping or clustering.",
      keyword_mapping_required: "Approve and map the keyword before recording a ranking.",
    };
    throw new Error(
      messages[error.message] ??
        "The keyword could not be saved. Check evidence, campaign, and current version.",
    );
  }
  return JSON.stringify(data);
}
export async function createResearch(client: SeoClient, input: z.infer<typeof researchInput>) {
  await requireSeoAdmin(client);
  const objective = `Keyword research configuration (data): ${JSON.stringify(input)}. Discover related, long-tail, questions and intent-specific opportunities. Never invent metrics. Save sources and dates. Deliverable must be a JSON array of keyword records: keyword, intent, discovery, topic, audience, priority, metrics (empty if unavailable), evidence [{url,retrieved_at,note}], source, researched_at, competitor, opportunity. Metrics require value, classification (provider-reported or estimate), provider, source_url and date. No approval or publishing.`;
  const c = campaignSchema.parse(
    await studioCommand(client, "campaign", {
      name: input.name,
      objective,
      country: input.country,
      language: input.language,
      priority: "P2",
    }),
  );
  await studioCommand(client, "pipeline", { campaign_id: c.id });
  return c;
}
export async function loadResearchTasks(client: SeoClient, campaign: string) {
  await requireSeoAdmin(client);
  const { data, error } = await client
    .from("seo_studio_tasks")
    .select("*")
    .eq("campaign_id", campaign)
    .order("created_at")
    .limit(50);
  if (error) throw new Error("Research tasks could not load.");
  return taskSchema.array().parse(data);
}
