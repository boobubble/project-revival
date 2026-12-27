import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { latencyInputSchema } from "./latency";
export const getLatencyHistory = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { latencyHistory } = await import("./latency.server");
  return latencyHistory(context.supabase);
});
export const runLiveLatency = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(latencyInputSchema).handler(async ({ context, data }) => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { runLatency } = await import("./latency.server");
  return runLatency(context.supabase, context.userId, (getRequestHeader("authorization") ?? "").replace(/^Bearer\s+/i, ""), data);
});