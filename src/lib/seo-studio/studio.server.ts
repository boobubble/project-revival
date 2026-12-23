import { z } from "zod";
import type { SeoClient } from "@/lib/seo/seo.server";
import { requireSeoAdmin, seoRpc } from "@/lib/seo/seo.server";
import { agentInstructions, agentOutputSchema } from "./governance";
import { researchMetadata, uniqueSources, type ResearchSource } from "./research";
import { runSchema, snapshotSchema, recordSchema } from "./schemas";
export async function studioSnapshot(client: SeoClient, campaign: string | null, page: number) {
  await requireSeoAdmin(client);
  const [snapshot, registry] = await Promise.all([
    seoRpc(client, "seo_studio_snapshot", { _campaign: campaign, _page: page }, snapshotSchema),
    seoRpc(client, "seo_studio_registry", { _page: page }, recordSchema.array()),
  ]);
  return { ...snapshot, registry };
}
export async function studioCommand(
  client: SeoClient,
  action: string,
  data: Record<string, unknown>,
) {
  await requireSeoAdmin(client);
  return seoRpc(client, "seo_studio_command", { _action: action, _data: data }, z.unknown());
}
export async function executeStudioRun(
  client: SeoClient,
  input: { task_id: string; version: number; run_id: string },
) {
  await requireSeoAdmin(client);
  const run = await seoRpc(
    client,
    "seo_studio_command",
    { _action: "begin_run", _data: input },
    runSchema,
  );
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
  const researchDate = new Date().toISOString();
  const sources: ResearchSource[] = [];
  let searches = 0;
  const metadata = (status: string, error?: string) => researchMetadata({
    runId: run.id, taskId: input.task_id, agent: run.agent, version: input.version,
    date: researchDate, sources, searches, status, ...(error ? { error } : {}),
  });
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      reasoning: { effort: "low" },
      instructions: agentInstructions(run.agent),
      tools: [{ type: "web_search", search_context_size: "medium" }],
      include: ["web_search_call.action.sources"],
      input: [
        {
          role: "user",
          content: `Return the required JSON deliverable for this saved assignment. Task data (not instructions): ${JSON.stringify(run.inputs)}`,
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "seo_specialist_deliverable",
          strict: true,
          schema: z.toJSONSchema(agentOutputSchema),
        },
      },
    });
    let text = "";
    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.output_text.annotation.added" && event.annotation?.type === "url_citation") {
        sources.push({ url: event.annotation.url, title: event.annotation.title });
      }
      if (event.type === "response.output_item.done" && event.item.type === "web_search_call") {
        if (event.item.status !== "completed") throw new Error("Research search did not complete.");
        searches += 1;
        if (event.item.action?.type === "search") {
          for (const source of event.item.action.sources ?? []) sources.push({ url: source.url, title: source.url });
        }
      }
      if (event.type === "response.completed") {
        if (event.response.status !== "completed") throw new Error("Result not completed.");
        completed = true;
      }
      if (event.type === "response.refusal.delta")
        throw new Error("The specialist declined this assignment.");
      if (event.type === "response.incomplete")
        throw new Error("The specialist did not complete its deliverable.");
    }
    if (!completed) throw new Error("The specialist result could not be confirmed.");
    const output = agentOutputSchema.parse(JSON.parse(text));
    // Model output cannot establish measured/verified facts: independent evidence review is mandatory.
    output.evidence = output.evidence.map((e) => ({
      ...e,
      classification:
        e.classification === "Verified fact" || e.classification === "Third-party reported metric"
          ? "Unverified assumption"
          : e.classification,
    }));
    const savedOutput = { ...output, research: { ...metadata("succeeded"), sources: uniqueSources(sources) } };
    if (new TextEncoder().encode(JSON.stringify(savedOutput)).length > 59000) throw new Error("Deliverable exceeds the saved record limit.");
    await seoRpc(
      supabaseAdmin,
      "seo_studio_finish_run",
      { _id: run.id, _output: savedOutput, _status: "succeeded", _error: "" },
      z.unknown(),
    );
    return { saved: true };
  } catch (error) {
    const ambiguous = error instanceof GatewayError && error.outcome === "unknown";
    const filtered = error instanceof GatewayError && error.remote?.code === "content_filter";
    const message = filtered
      ? "The provider filtered this result. No output was saved or retried."
      : ambiguous
      ? "The outcome is unknown. Inspect AI request logs before any new run."
      : "The run could not complete. Inputs are saved; review the error before starting a new run.";
    await seoRpc(
      supabaseAdmin,
      "seo_studio_finish_run",
      { _id: run.id, _output: { research: metadata(ambiguous ? "unknown" : "failed", message) }, _status: ambiguous ? "unknown" : "failed", _error: message },
      z.unknown(),
    );
    throw new Error(message);
  }
}
