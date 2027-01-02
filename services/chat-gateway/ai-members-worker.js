/** Separate opt-in process, never imported by the gateway. Node 22+, existing npm dependencies. */
import { createClient } from "@supabase/supabase-js";
const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
};
if (process.env.AI_ROOM_WORKER_ENABLED !== "true") {
  console.log("AI room worker disabled. No subscription or AI request started.");
} else {
  const origin = new URL(required("AI_ROOM_APP_ORIGIN"));
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error("Use the explicitly authorized HTTPS app origin");
  const client = createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = required("LOVABLE_CRON_SECRET");
  let timer,
    busy = false,
    queued = false,
    stopped = false,
    channel;
  async function wake() {
    if (stopped) return;
    if (busy) {
      queued = true;
      return;
    }
    busy = true;
    const started = Date.now();
    clearTimeout(timer);
    let nextMs = null;
    try {
      const r = await fetch(new URL("/api/public/ai-chatroom-tick", origin), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(60000),
      });
      if (!r.ok) throw new Error(`Worker HTTP ${r.status}`);
      const result = await r.json();
      nextMs = result.nextMs;
      // Drain selected events, not arbitrary rooms. Durable claims own concurrency/idempotency.
      if (result.processed === 2) queued = true;
    } catch (e) {
      console.error(e instanceof Error ? e.message : "Worker request failed");
      nextMs = 40000;
    } finally {
      busy = false;
      if (stopped) return;
      if (queued) {
        queued = false;
        timer = setTimeout(wake, 1000);
      } else if (typeof nextMs === "number")
        timer = setTimeout(wake, Math.max(1000, Math.min(nextMs, 40000) - (Date.now() - started)));
    }
  }
  channel = client
    .channel("ai-room-worker", { config: { private: true } })
    .on("broadcast", { event: "wake" }, () => void wake())
    .subscribe((status) => {
      if (status === "SUBSCRIBED") void wake();
    });
  async function stop() {
    stopped = true;
    clearTimeout(timer);
    await client.removeChannel(channel);
  }
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}
