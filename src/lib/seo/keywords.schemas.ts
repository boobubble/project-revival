import { z } from "zod";
import { publicSource } from "@/lib/seo-studio/research";
import { campaignSchema, taskSchema } from "@/lib/seo-studio/schemas";
export const intents = ["informational", "commercial", "transactional", "navigational"] as const;
export const discoveries = [
  "related",
  "long-tail",
  "question",
  "commercial",
  "transactional",
  "informational",
  "competitor",
] as const;
const text = z.string().trim().min(1).max(200);
const publicUrl = z.string().url().refine(publicSource, "Use a public source URL.");
export const metricSchema = z.object({
  value: z.union([z.number().nonnegative(), z.string().max(500), z.array(z.string()).max(30)]),
  classification: z.enum(["provider-reported", "estimate"]),
  provider: text,
  source_url: publicUrl,
  date: z.string().date(),
});
export const keywordInput = z.object({
  keyword: text,
  intent: z.enum(intents),
  discovery: z.enum(discoveries).default("related"),
  topic: text,
  audience: text,
  priority: z.enum(["P0", "P1", "P2", "P3"]),
  metrics: z
    .object({
      volume: metricSchema.optional(),
      difficulty: metricSchema.optional(),
      cpc: metricSchema.optional(),
      competition: metricSchema.optional(),
      serp_features: metricSchema.optional(),
    })
    .default({}),
  evidence: z
    .array(
      z.object({
        url: publicUrl,
        retrieved_at: z.string().date(),
        note: z.string().min(1).max(4000),
      }),
    )
    .min(1)
    .max(50),
  source: text,
  researched_at: z.string().date(),
  competitor: z.string().max(200).default(""),
  opportunity: z.string().max(2000).default(""),
});
export const keywordSchema = keywordInput.extend({
  id: z.string().uuid(),
  campaign_id: z.string().uuid(),
  country: z.string(),
  language: z.string(),
  version: z.number(),
  status: z.enum(["draft", "in_review", "approved", "rejected"]),
  verification: z.enum(["unverified", "provider-reported", "verified"]),
  target_url: z.string(),
  cms_content_id: z.string().nullable(),
  cluster_id: z.string().nullable(),
  cluster_role: z.string(),
  task_id: z.string().nullable(),
  task_version: z.number().nullable(),
  run_id: z.string().nullable(),
  created_at: z.string(),
  review_reason: z.string(),
});
export type Keyword = z.infer<typeof keywordSchema>;
export const clusterSchema = z.object({
  id: z.string(),
  campaign_id: z.string(),
  name: z.string(),
  primary_keyword: z.string(),
  topic: z.string(),
  audience: z.string(),
  intent: z.string(),
  content_type: z.string(),
  recommended_url: z.string(),
  priority: z.string(),
  reason: z.string(),
  member_count: z.number(),
});
export const rankingSchema = z.object({
  id: z.string(),
  keyword_id: z.string(),
  keyword: z.string(),
  target_url: z.string(),
  engine: z.string(),
  country: z.string(),
  device: z.string(),
  position: z.number(),
  observed_at: z.string(),
  provider: z.string(),
  source_url: z.string(),
  evidence: z.string(),
});
export const keywordSnapshot = z.object({
  keywords: z.array(keywordSchema),
  total: z.number(),
  campaigns: z.array(campaignSchema),
  clusters: z.array(clusterSchema),
  rankings: z.array(rankingSchema),
  history: z.array(
    z.object({
      id: z.string(),
      keyword_id: z.string().nullable(),
      action: z.string(),
      version: z.number(),
      actor: z.string(),
      reason: z.string(),
      created_at: z.string(),
      snapshot: z.unknown().transform((v) => JSON.stringify(v)),
    }),
  ),
  counts: z.object({
    researched: z.number(),
    approved: z.number(),
    highPriority: z.number(),
    unmapped: z.number(),
    awaitingReview: z.number(),
    opportunities: z.number(),
    clusters: z.number(),
    rankings: z.number(),
  }),
  execution_enabled: z.boolean(),
});
export const keywordQuery = z.object({
  campaign: z.string().uuid().nullable(),
  search: z.string().max(200),
  status: z.string().max(30),
  page: z.number().int().min(0).max(10000),
  intent: z.string().max(30),
  priority: z.string().max(10),
  country: z.string().max(10),
  sort: z.string().max(20),
  section: z.string().max(50),
});
const base = { campaign_id: z.string().uuid(), reason: z.string().trim().min(1).max(4000) };
const ref = { ...base, id: z.string().uuid(), version: z.number().int().positive() };
export const importKeywords = z.object({
  ...base,
  task_id: z.string().uuid().optional(),
  task_version: z.number().int().positive().optional(),
  run_id: z.string().uuid().optional(),
  keywords: z.array(keywordInput).min(1).max(100),
});
export const keywordCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("import"), data: importKeywords }),
  z.object({ action: z.literal("revise"), data: z.object({ ...ref, keyword: keywordInput }) }),
  z.object({ action: z.literal("submit"), data: z.object(ref) }),
  z.object({
    action: z.literal("review"),
    data: z.object({
      ...ref,
      reviewer_agent: z.literal(1),
      decision: z.enum(["approved", "rejected"]),
      verification: z.enum(["unverified", "provider-reported", "verified"]),
    }),
  }),
  z.object({
    action: z.literal("map"),
    data: z.object({
      ...ref,
      target_url: z.string().min(1).max(300),
      cms_content_id: z.string().uuid().optional(),
    }),
  }),
  z.object({
    action: z.literal("cluster"),
    data: z.object({
      ...base,
      name: text,
      primary_keyword: text,
      topic: text,
      audience: text,
      intent: z.enum(intents),
      content_type: z.enum(["landing_page", "blog_post", "guide"]),
      recommended_url: z.string().max(300),
      priority: z.enum(["P0", "P1", "P2", "P3"]),
    }),
  }),
  z.object({
    action: z.literal("assign_cluster"),
    data: z.object({
      ...ref,
      cluster_id: z.string().uuid(),
      cluster_role: z.enum(["primary", "secondary", "supporting", "question"]),
    }),
  }),
  z.object({
    action: z.literal("ranking"),
    data: z.object({
      ...ref,
      engine: z.enum(["Google", "Bing"]),
      device: z.enum(["desktop", "mobile"]),
      position: z.number().min(1),
      observed_at: z.string().date(),
      provider: text,
      source_url: publicUrl,
      evidence: z.string().trim().min(1).max(8000),
    }),
  }),
]);
export const researchInput = z.object({
  name: text,
  seed_keywords: z.array(text).min(1).max(30),
  competitors: z.array(z.string().regex(/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i)).max(20),
  country: campaignSchema.shape.country,
  language: text,
  intent: z.enum(intents),
  discovery: z.enum(discoveries),
});
export const researchTasks = z.array(taskSchema);
