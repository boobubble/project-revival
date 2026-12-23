import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { CLASSIFICATIONS, RECORD_KINDS } from "@/lib/seo-studio/governance";
import { commandInput } from "@/lib/seo-studio/schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
import { publicSource } from "@/lib/seo-studio/research";
import { supabaseForUser, result } from "../supabase";
export const remoteEvidence = z
  .object({
    campaign_id: z.string().uuid(),
    kind: z.enum(RECORD_KINDS),
    registry_key: z.string().min(1).max(200),
    task_id: z.string().uuid(),
    agent: z.number().int().min(1).max(7),
    input_version: z.number().int().min(1),
    research_date: z.string().date(),
    source_urls: z.array(z.string().url().refine(publicSource)).max(50),
    evidence_summary: z.string().min(1).max(20000),
    classification: z.enum(CLASSIFICATIONS),
    confidence: z.enum(["low", "medium", "high"]),
    model_information: z.string().max(200),
    reason: z.string().min(1).max(4000),
  })
  .strict();
export default defineTool({
  name: "save_research_evidence",
  title: "Save research evidence",
  description:
    "Append research with agent/task/version, source URLs, date, confidence and classification; provenance is caller-reported, not independent approval.",
  inputSchema: remoteEvidence.shape,
  annotations: { readOnlyHint: false, destructiveHint: false },
  handler: async (data, ctx) => {
    const validated = remoteEvidence.parse(data);
    const input = commandInput.parse({
      action: "record",
      data: {
        campaign_id: validated.campaign_id,
        kind: validated.kind,
        registry_key: validated.registry_key,
        reason: validated.reason,
        body: {
          ...validated,
          provenance: "ChatGPT MCP caller-reported; independent verification required",
          submittedAt: new Date().toISOString(),
        },
      },
    });
    const client = await supabaseForUser(ctx);
    const { data: task, error } = await client
      .from("seo_studio_tasks")
      .select("id,campaign_id,version,agent")
      .eq("id", validated.task_id)
      .single();
    if (
      error ||
      !task ||
      task.campaign_id !== validated.campaign_id ||
      task.version !== validated.input_version ||
      task.agent !== validated.agent
    )
      throw new Error(
        "Research must match the current assigned task, campaign, agent and version.",
      );
    return result(await studioCommand(client, input.action, input.data));
  },
});
