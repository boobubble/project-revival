// @vitest-environment node
import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { latencyHistory, runLatency } from "@/lib/system/latency.server";
import { defaultThresholds } from "@/lib/system/latency";
it.each([false, null])("rejects unauthorized configuration administrators before history or network access: %s", async (data) => {
  const from = vi.fn();
  const rpc = vi.fn(async () => ({ data, error: null }));
  const client = { rpc, from } as unknown as SupabaseClient<Database>;
  const fetcher = vi.spyOn(globalThis, "fetch");
  try {
    await expect(runLatency(client, "untrusted", "never-forward", { command: "yaarzo full-check", thresholds: defaultThresholds })).rejects.toThrow("super-administrator");
    await expect(latencyHistory(client)).rejects.toThrow("super-administrator");
    expect(from).not.toHaveBeenCalled(); expect(fetcher).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("system_is_config_admin");
  } finally { fetcher.mockRestore(); }
});