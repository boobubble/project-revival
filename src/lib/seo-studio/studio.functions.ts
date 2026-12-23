import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { commandInput, snapshotInput, runInput } from "./schemas";
export const getStudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => snapshotInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { studioSnapshot } = await import("./studio.server");
    return studioSnapshot(context.supabase, data.campaign, data.page);
  });
export const saveStudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => commandInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { studioCommand } = await import("./studio.server");
    await studioCommand(context.supabase, data.action, data.data);
    return { saved: true };
  });
export const runStudioAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => runInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { executeStudioRun } = await import("./studio.server");
    return executeStudioRun(context.supabase, data);
  });

export const getStudioConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { studioConnection } = await import("./connection.server");
    return studioConnection(context.supabase);
  });
