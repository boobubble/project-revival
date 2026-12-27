import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireConfigurationAdmin, loadConfiguration } from "./configuration.server";
import { approvedEndpoint, allowedHosts } from "./validation.server";
import { DEFAULT_SUPABASE_URL } from "./contracts";
import { LIVE_PUBLIC_KEY } from "./deployment";
import { measureHttp, measureSocket, unavailable, type HttpProbe } from "./latency-probes.server";
import { selectedComponents, summarizeLatency, type LatencyInput, type LatencyReport, type LatencyResult } from "./latency";

export async function latencyHistory(client: SupabaseClient<Database>) {
  await requireConfigurationAdmin(client);
  const { data, error } = await client.from("system_latency_checks").select("report").order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error("Diagnostic history is unavailable. No results were fabricated.");
  return (data ?? []).map((r) => r.report as unknown as LatencyReport);
}
export async function runLatency(client: SupabaseClient<Database>, actor: string, token: string, input: LatencyInput): Promise<LatencyReport> {
  await requireConfigurationAdmin(client);
  const state = await loadConfiguration();
  const independent = import.meta.env["VITE_YAARZO_INSTALLATION_MODE"] === "independent";
  const hosts = [...allowedHosts(), ...(!independent ? ["yaarzo.com", "www.yaarzo.com", "yaarzo-chat-play-connect.lovable.app"] : [])];
  const domain = state.settings.find((r) => r.key === "application")?.value["domain"];
  let origin = "";
  try { origin = approvedEndpoint(typeof domain === "string" && domain ? domain : independent ? "" : "https://yaarzo-chat-play-connect.lovable.app", hosts).origin; } catch { /* fail closed below */ }
  const supabaseOrigin = independent ? (process.env["SUPABASE_URL"] ?? "") : DEFAULT_SUPABASE_URL;
  const key = independent ? (process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "") : LIVE_PUBLIC_KEY;
  const headers = { apikey: key };
  const probes: HttpProbe[] = origin ? [
    { component: "Website", endpoint: origin + "/" },
    { component: "API", endpoint: origin + "/api/public/health" },
    { component: "Critical runtime", endpoint: origin + "/api/public/runtime" },
  ] : [];
  if (supabaseOrigin && key) {
    approvedEndpoint(supabaseOrigin, hosts);
    probes.push({ component: "Supabase", endpoint: supabaseOrigin + "/rest/v1/chat_rooms?select=id&limit=0", headers }, { component: "Authentication health", endpoint: supabaseOrigin + "/auth/v1/health", headers });
  }
  const selected = selectedComponents(input.command);
  const results: LatencyResult[] = [];
  // Sequential HTTP requests respect worker outbound limits; each has its own timeout.
  for (const probe of probes.filter((p) => selected.includes(p.component))) results.push(await measureHttp(probe, input.thresholds));
  for (const component of selected.filter((c) => !c.startsWith("WebSocket") && !results.some((r) => r.component === c))) results.push(unavailable(component, "A trusted application endpoint or active Supabase binding is not configured."));
  if (selected.includes("WebSocket handshake")) {
    const gateway = state.integrations.find((r) => r.identifier === "websocket")?.public_configuration["url"];
    let endpoint = "";
    try { if (typeof gateway === "string") { const u = approvedEndpoint(gateway, hosts, ["wss:"]); if (u.search || u.hash) throw new Error("Invalid gateway URL"); endpoint = u.href; } } catch { /* blocked host never receives a token */ }
    results.push(...(endpoint && origin && token ? await measureSocket({ endpoint, origin, token, userId: actor, thresholds: input.thresholds }) : [unavailable("WebSocket handshake", "Trusted saved gateway, application origin or administrator session is missing."), unavailable("WebSocket round trip", "No socket was opened; gateway activation is not changed by diagnostics.")]));
  }
  const report: LatencyReport = { id: crypto.randomUUID(), initiatedBy: actor, command: input.command, checkedAt: new Date().toISOString(), thresholds: input.thresholds, results, summary: summarizeLatency(results), saved: true };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const saved = await supabaseAdmin.from("system_latency_checks").insert({ id: report.id, administrator_id: actor, command: input.command, report: report as unknown as NonNullable<Json> });
  if (saved.error) report.saved = false;
  return report;
}