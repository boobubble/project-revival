import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  configureCompetitionRewardsSchema,
  finalizeCompetitionSchema,
} from "./competition-rewards";

export const configureCompetitionRewards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => configureCompetitionRewardsSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { configureCompetitionRewards: save } = await import("./competition-rewards.server");
    return save(context.supabase, data);
  });

export const finalizeCompetition = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => finalizeCompetitionSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { finalizeCompetition: finalize } = await import("./competition-rewards.server");
    return finalize(context.supabase, data);
  });
