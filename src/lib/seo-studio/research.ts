import { z } from "zod";
export const sourceSchema = z.object({ url: z.string().url(), title: z.string() });
export type ResearchSource = z.infer<typeof sourceSchema>;
export function publicSource(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[|0\.)/i.test(u.hostname)
    );
  } catch {
    return false;
  }
}
export function uniqueSources(sources: ResearchSource[]) {
  return [
    ...new Map(sources.filter((s) => publicSource(s.url)).map((s) => [s.url, s])).values(),
  ].slice(0, 50);
}
export function researchMetadata(input: {
  runId: string;
  taskId: string;
  agent: number;
  version: number;
  date: string;
  sources: ResearchSource[];
  searches: number;
  status: string;
  error?: string;
  provider?: string;
  model?: string;
}) {
  return {
    provider: input.provider ?? "OpenAI via Lovable AI",
    model: input.model ?? "openai/gpt-6.1-sol",
    transport: input.provider === "anthropic" ? "Messages API" : "Responses API",
    agent: input.agent,
    runId: input.runId,
    taskId: input.taskId,
    inputVersion: input.version,
    outputVersion: input.status === "succeeded" ? input.version + 1 : null,
    researchDate: input.date,
    sources: uniqueSources(input.sources),
    searchCalls: input.searches,
    executionStatus: input.status,
    error: input.error ?? "",
    applicationRetries: [],
    retryPolicy: "SDK safe transport retries only; application does not replay inference",
    evidenceSummary:
      "Search citations are provenance, not independent verification or measured keyword/traffic/backlink metrics.",
  };
}
