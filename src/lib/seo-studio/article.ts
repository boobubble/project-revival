import { z } from "zod";
export const providerSchema = z.enum(["openai", "anthropic", "scalemax"]);
export type ArticleProvider = z.infer<typeof providerSchema>;
export const selectionSchema = z.object({
  provider: providerSchema,
  model: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[a-zA-Z0-9._:-]+$/),
});
export const articleInput = selectionSchema.extend({
  topic: z.string().trim().min(1).max(300),
  contentType: z.enum(["SEO Blog Article", "Landing Page", "Pillar Page", "Content Refresh"]),
  country: z.enum(["IN", "PK", "US", "GB", "CA", "AU"]).default("IN"),
  language: z.string().trim().min(1).max(40).default("English"),
  targetUrl: z.union([z.literal(""), z.string().url().max(500)]).default(""),
});
export type ArticleInput = z.infer<typeof articleInput>;
export const articleCampaignInput = z.object({ campaign: z.string().uuid() });
export const providerSettingsInput = z
  .object({
    provider: providerSchema,
    models: z.array(selectionSchema.shape.model).min(1).max(50),
    defaultModel: selectionSchema.shape.model,
    expectedVersion: z.number().int().min(0),
    confirm: z.literal(true),
  })
  .refine(
    (v) => v.models.includes(v.defaultModel),
    "Default model must belong to the approved model list.",
  );
export const ARTICLE_RECIPE_KEY = "article-generator-input";
export const ARTICLE_OBJECTIVE_PREFIX = "[Article Generator] ";
export function recipeFromObjective(objective: string) {
  if (!objective.startsWith(ARTICLE_OBJECTIVE_PREFIX)) return null;
  return articleInput.parse(
    JSON.parse(objective.slice(ARTICLE_OBJECTIVE_PREFIX.length).split("\n")[0] ?? ""),
  );
}
export function recipeFromRecord(body: string) {
  try {
    return articleInput.safeParse(JSON.parse(body));
  } catch {
    return null;
  }
}
export const ARTICLE_ORDER = [2, 3, 4, 5, 7, 6, 1] as const;
export const ARTICLE_STAGES: Record<number, string> = {
  2: "Researching keywords",
  3: "Analysing competitors",
  4: "Planning article structure",
  5: "Developing content strategy",
  7: "Writing final article",
  6: "Validating SEO requirements",
  1: "Final quality review",
};
export function taskCanRun(
  task: { id: string; status: string; dependencies: string[] },
  tasks: { id: string; status: string }[],
  runs: { task_id: string; status: string }[],
) {
  return (
    ["Assigned", "In Progress", "Needs Revision", "Revision Required"].includes(task.status) &&
    !runs.some((r) => r.task_id === task.id && ["running", "unknown"].includes(r.status)) &&
    task.dependencies.every((id) => tasks.some((t) => t.id === id && t.status === "Completed"))
  );
}
export const articleDraftSchema = z.object({
  headline: z.string().max(200),
  seoTitle: z.string().max(200),
  metaDescription: z.string().max(500),
  body: z.string().trim().min(1).max(50000),
});
export type ArticleDraft = z.infer<typeof articleDraftSchema>;
export function encodeArticleDraft(draft: ArticleDraft) {
  const parsed = articleDraftSchema.parse(draft);
  return `${parsed.body}\n\n<!-- YAARZO_ARTICLE_METADATA ${JSON.stringify({ headline: parsed.headline, seoTitle: parsed.seoTitle, metaDescription: parsed.metaDescription })} -->`;
}
export function decodeArticleDraft(text: string): ArticleDraft {
  const match = /\n\n<!-- YAARZO_ARTICLE_METADATA (.*?) -->$/s.exec(text);
  if (match?.[1]) {
    try {
      return articleDraftSchema.parse({
        ...JSON.parse(match[1]),
        body: text.slice(0, match.index),
      });
    } catch {
      /* Preserve the original text if metadata cannot be verified. */
    }
  }
  return { headline: "", seoTitle: "", metaDescription: "", body: text };
}
export function runModelLabel(output: string, legacy: string) {
  try {
    const research = z.object({ research: selectionSchema }).safeParse(JSON.parse(output));
    return research.success
      ? `${research.data.research.provider} / ${research.data.research.model}`
      : legacy;
  } catch {
    return legacy;
  }
}
