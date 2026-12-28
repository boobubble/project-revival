import { z } from "zod";
import { PRIORITIES, STATUS, RECORD_KINDS, CLASSIFICATIONS } from "./governance";
import { selectionSchema } from "./article";
const uuid = z.string().uuid();
const common = { id: uuid, created_at: z.string(), updated_at: z.string() };
export const campaignSchema = z.object({
  ...common,
  name: z.string(),
  objective: z.string(),
  country: z.enum(["IN", "PK", "US", "GB", "CA", "AU"]),
  language: z.string(),
  priority: z.enum(PRIORITIES),
  status: z.enum(STATUS),
});
export const taskSchema = z.object({
  ...common,
  campaign_id: uuid,
  objective: z.string(),
  agent: z.number().int().min(1).max(7),
  priority: z.enum(PRIORITIES),
  evidence: z.string(),
  expected_deliverable: z.string(),
  acceptance_criteria: z.string(),
  dependencies: z.array(uuid),
  deliverable: z.string(),
  status: z.enum(STATUS),
  version: z.number(),
  cms_content_id: uuid.nullable(),
});
export const runSchema = z.object({
  ...common,
  task_id: uuid,
  agent: z.number(),
  task_version: z.number(),
  inputs: z.unknown().transform((v) => JSON.stringify(v)),
  output: z.unknown().transform((v) => JSON.stringify(v ?? null)),
  model: z.string(),
  status: z.enum(["running", "succeeded", "failed", "unknown"]),
  error: z.string(),
});
export const recordSchema = z.object({
  ...common,
  campaign_id: uuid,
  kind: z.enum(RECORD_KINDS),
  registry_key: z.string(),
  country: z.string(),
  language: z.string(),
  version: z.number(),
  body: z.record(z.string(), z.unknown()).transform((v) => JSON.stringify(v)),
  reason: z.string(),
});
export const decisionSchema = z.object({
  ...common,
  task_id: uuid,
  task_version: z.number(),
  reviewer_agent: z.number(),
  decision: z.string(),
  reason: z.string(),
  verification: z.string(),
});
export const snapshotSchema = z.object({
  campaigns: z.array(campaignSchema),
  tasks: z.array(taskSchema),
  runs: z.array(runSchema),
  records: z.array(recordSchema),
  registry: z.array(recordSchema).default([]),
  decisions: z.array(decisionSchema),
  settings: z.object({ execution_enabled: z.boolean(), owner_instruction: z.string() }),
  counts: z.object({
    campaigns: z.number(),
    runs: z.number(),
    completed: z.number(),
    review: z.number(),
  }),
});
export type StudioSnapshot = z.infer<typeof snapshotSchema>;
export type StudioTask = z.infer<typeof taskSchema>;
export const snapshotInput = z.object({
  campaign: uuid.nullable(),
  page: z.number().int().min(0).max(10000),
});
export const campaignInput = z.object({
  name: z.string().trim().min(1).max(160),
  objective: z.string().trim().min(1).max(8000),
  country: campaignSchema.shape.country,
  language: z.string().trim().min(1).max(40),
  priority: z.enum(PRIORITIES),
});
export const taskInput = z.object({
  campaign_id: uuid,
  objective: z.string().trim().min(1).max(8000),
  agent: z.number().int().min(1).max(7),
  priority: z.enum(PRIORITIES),
  evidence: z.string().max(20000),
  expected_deliverable: z.string().trim().min(1).max(8000),
  acceptance_criteria: z.string().trim().min(1).max(8000),
  dependencies: z.array(uuid).max(30),
});
const taskRef = { task_id: uuid, version: z.number().int().min(1) };
export const commandInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("campaign"), data: campaignInput }),
  z.object({ action: z.literal("pipeline"), data: z.object({ campaign_id: uuid }) }),
  z.object({
    action: z.literal("campaign_status"),
    data: z.object({
      campaign_id: uuid,
      status: z.enum(STATUS),
      reason: z.string().trim().min(1).max(4000),
    }),
  }),
  z.object({
    action: z.literal("handoff"),
    data: z.object({
      ...taskRef,
      title: z.string().trim().min(1).max(200),
      slug: z.string().trim().min(3).max(80),
      content_type: z.enum(["landing_page", "blog_post"]),
      language_code: z.string().trim().min(2).max(12),
    }),
  }),
  z.object({ action: z.literal("task"), data: taskInput }),
  z.object({
    action: z.literal("deliverable"),
    data: z.object({ ...taskRef, deliverable: z.string().trim().min(1).max(60000) }),
  }),
  z.object({
    action: z.literal("decision"),
    data: z.object({
      ...taskRef,
      reviewer_agent: z.number().int().min(1).max(7),
      decision: z.enum([
        "Approved",
        "Rejected",
        "Revision Required",
        "Verified",
        "Completed",
        "Reviewed",
      ]),
      evidence_checks: z
        .array(
          z.object({
            classification: z.enum(CLASSIFICATIONS),
            claim: z.string().min(1).max(4000),
            source: z.string().max(2000),
            collectedAt: z.string().max(40),
          }),
        )
        .max(50)
        .optional(),
      reason: z.string().trim().min(1).max(4000),
      verification: z.string().max(8000),
    }),
  }),
  z.object({
    action: z.literal("status"),
    data: z.object({
      ...taskRef,
      status: z.enum([
        "Not Started",
        "Assigned",
        "In Progress",
        "Blocked",
        "Submitted for Review",
        "Under Review",
        "Cancelled",
        "Revision Required",
      ]),
      reason: z.string().trim().min(1).max(4000),
    }),
  }),
  z.object({
    action: z.literal("settings"),
    data: z.object({
      execution_enabled: z.boolean(),
      owner_instruction: z.string().trim().min(1).max(4000),
    }),
  }),
  z.object({
    action: z.literal("record"),
    data: z.object({
      campaign_id: uuid,
      kind: z.enum(RECORD_KINDS),
      registry_key: z.string().trim().min(1).max(200),
      body: z
        .record(z.string(), z.unknown())
        .refine(
          (v) => new TextEncoder().encode(JSON.stringify(v)).length <= 60000,
          "Record is too large.",
        ),
      reason: z.string().trim().min(1).max(4000),
    }),
  }),
]);
export const runInput = z.object({ ...taskRef, run_id: uuid, selection: selectionSchema.optional() });
