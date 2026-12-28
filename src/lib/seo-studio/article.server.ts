import { z } from "zod";
import { requireSeoAdmin, seoRpc, type SeoClient } from "@/lib/seo/seo.server";
import {
  articleInput,
  ARTICLE_RECIPE_KEY,
  ARTICLE_ORDER,
  ARTICLE_OBJECTIVE_PREFIX,
  taskCanRun,
  type ArticleInput,
} from "./article";
import { validateArticleSelection } from "./providers.server";
import { recordSchema, campaignSchema } from "./schemas";
import { studioCommand, studioSnapshot, executeStudioRun } from "./studio.server";

export async function savedArticleRecipe(
  client: SeoClient,
  campaign: string,
): Promise<ArticleInput> {
  await requireSeoAdmin(client);
  const { data, error } = await client
    .from("seo_studio_records")
    .select("*")
    .eq("campaign_id", campaign)
    .eq("registry_key", ARTICLE_RECIPE_KEY)
    .eq("kind", "brief")
    .order("version", { ascending: false })
    .limit(1);
  if (error) throw new Error("Saved article settings could not load. No run started.");
  const record = recordSchema.array().parse(data)[0];
  if (!record) throw new Error("This campaign has no saved article-generator settings.");
  return articleInput.parse(JSON.parse(record.body));
}
export async function prepareArticle(client: SeoClient, input: ArticleInput) {
  await requireSeoAdmin(client);
  const recipe = articleInput.parse(input);
  await validateArticleSelection(client, recipe);
  const campaign = await seoRpc(
    client,
    "seo_studio_command",
    {
      _action: "campaign",
      _data: {
        name: recipe.topic.slice(0, 160),
        country: recipe.country,
        language: recipe.language,
        priority: "P2",
        objective: `${ARTICLE_OBJECTIVE_PREFIX}${JSON.stringify(recipe)}\nProduce complete reader-focused article with introduction, H2/H3 headings, examples, conclusion and FAQs; SEO title, description, slug, intent, keywords, contextual links, canonical/schema recommendations, source dates and unresolved checklist. Metrics and references require evidence. No automatic approval or publication.`,
      },
    },
    campaignSchema,
  );
  try {
    await studioCommand(client, "record", {
      campaign_id: campaign.id,
      kind: "brief",
      registry_key: ARTICLE_RECIPE_KEY,
      body: recipe,
      reason:
        "Explicit article request; immutable run outputs retain selected provider/model. Human review and CMS gates remain active.",
    });
    await studioCommand(client, "pipeline", { campaign_id: campaign.id });
    const result = await continueArticle(client, campaign.id);
    return { campaign: campaign.id, ...result };
  } catch (error) {
    // Surface the saved campaign so a partial setup is never blindly replayed.
    return {
      campaign: campaign.id,
      status: "blocked",
      completed: 0,
      message:
        error instanceof Error
          ? error.message
          : "Setup stopped. Inspect the saved campaign before retrying.",
    };
  }
}
export async function continueArticle(client: SeoClient, campaign: string) {
  await requireSeoAdmin(client);
  const recipe = await savedArticleRecipe(client, campaign);
  const selection = await validateArticleSelection(client, recipe);
  let completed = 0;
  // Bounded, sequential user-triggered work. Never advances review/approval statuses.
  for (const agent of ARTICLE_ORDER) {
    const snapshot = await studioSnapshot(client, campaign, 0);
    if (!snapshot.settings.execution_enabled)
      throw new Error("Owner-enabled execution is required. Saved assignments are unchanged.");
    const candidates = snapshot.tasks.filter(
      (t) => t.agent === agent && t.objective.startsWith("[Department pipeline]"),
    );
    if (candidates.length !== 1)
      throw new Error(
        "Expected exactly one saved pipeline assignment per specialist. Inspect advanced assignments.",
      );
    const task = candidates[0];
    if (!task || !taskCanRun(task, snapshot.tasks, snapshot.runs)) continue;
    await executeStudioRun(client, {
      task_id: task.id,
      version: task.version,
      run_id: crypto.randomUUID(),
      selection,
    });
    completed += 1;
  }
  return {
    status: "review",
    completed,
    message: completed
      ? "Available stages saved for human review. Continue after dependent assignments are reviewed and completed."
      : "No eligible stage. Review dependencies or active/unknown runs before retrying.",
  };
}
