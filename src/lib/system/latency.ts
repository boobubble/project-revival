import { z } from "zod";

export const diagnosticCommands = ["yaarzo health", "yaarzo latency", "yaarzo websocket", "yaarzo database", "yaarzo api", "yaarzo full-check"] as const;
export const thresholdsSchema = z.object({
  slowMs: z.number().int().min(1).max(30000),
  criticalMs: z.number().int().min(2).max(30000),
  timeoutMs: z.number().int().min(1000).max(15000),
}).refine((v) => v.slowMs < v.criticalMs && v.criticalMs < v.timeoutMs, "Use slow < critical < timeout.");
export const defaultThresholds = { slowMs: 500, criticalMs: 2000, timeoutMs: 8000 };
export const latencyInputSchema = z.object({ command: z.enum(diagnosticCommands), thresholds: thresholdsSchema });
export type LatencyInput = z.infer<typeof latencyInputSchema>;
export type LatencyStatus = "Healthy" | "Slow" | "Critical" | "Unavailable";
export type LatencyResult = { component: string; endpoint: string; kind: "HTTP headers" | "WebSocket handshake" | "WebSocket round trip"; latencyMs: number | null; elapsedMs: number | null; status: LatencyStatus; reason: string; timedOut: boolean; httpStatus?: number };
export type LatencyReport = { id: string; initiatedBy: string; command: LatencyInput["command"]; checkedAt: string; thresholds: LatencyInput["thresholds"]; results: LatencyResult[]; summary: ReturnType<typeof summarizeLatency>; saved: boolean };
export function latencyStatus(ms: number, t: LatencyInput["thresholds"]): LatencyStatus {
  return ms >= t.criticalMs ? "Critical" : ms >= t.slowMs ? "Slow" : "Healthy";
}
export function summarizeLatency(results: LatencyResult[]) {
  const values = results.flatMap((r) => r.latencyMs === null ? [] : [r.latencyMs]);
  const failures = results.filter((r) => r.status === "Unavailable").length;
  const status: LatencyStatus = failures ? "Unavailable" : results.some((r) => r.status === "Critical") ? "Critical" : results.some((r) => r.status === "Slow") ? "Slow" : "Healthy";
  return { status, minMs: values.length ? Math.min(...values) : null, avgMs: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null, maxMs: values.length ? Math.max(...values) : null, failures, timeouts: results.filter((r) => r.timedOut).length };
}
export function selectedComponents(command: LatencyInput["command"]) {
  if (command === "yaarzo database") return ["Supabase"];
  if (command === "yaarzo api") return ["API", "Critical runtime"];
  if (command === "yaarzo websocket") return ["WebSocket handshake", "WebSocket round trip"];
  return ["Website", "API", "Supabase", "Authentication health", "Critical runtime", "WebSocket handshake", "WebSocket round trip"];
}