import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { isMissingContract } from "./contracts";
import {
  configureCompetitionRewardsSchema,
  finalizeCompetitionSchema,
  type ConfigureCompetitionRewardsInput,
  type FinalizeCompetitionInput,
} from "./competition-rewards";
import { requirePlatformAdmin } from "./social.server";

type Client = SupabaseClient<Database>;
type RpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

function rpc(client: Client, name: string, args: Record<string, unknown>) {
  return (client as unknown as RpcClient).rpc(name, args);
}

function unavailable(error: { message: string; code?: string }) {
  if (!isMissingContract(error)) return null;
  return {
    ok: false as const,
    error: "Competition rewards are unavailable until Proposal 08 is approved and applied.",
  };
}

export async function configureCompetitionRewards(
  client: Client,
  input: ConfigureCompetitionRewardsInput,
) {
  const checked = configureCompetitionRewardsSchema.parse(input);
  await requirePlatformAdmin(client);
  const { data, error } = await rpc(client, "social_competition_configure", {
    _competition: checked.competitionId,
    _settings: checked.settings,
  });
  if (error) {
    const missing = unavailable(error);
    if (missing) return missing;
    console.error("[social_competition_configure] failed", {
      code: error.code ?? null,
      message: error.message.slice(0, 120),
    });
    throw new Error(
      "Reward settings could not be saved. The database rejected the change; please retry.",
    );
  }
  return {
    ok: true as const,
    data: z.object({ saved: z.literal(true) }).parse(data),
  };
}

export async function finalizeCompetition(client: Client, input: FinalizeCompetitionInput) {
  const checked = finalizeCompetitionSchema.parse(input);
  await requirePlatformAdmin(client);
  const { data, error } = await rpc(client, "social_competition_finalize", {
    _competition: checked.competitionId,
    _first: checked.first,
    _second: checked.second,
    _third: checked.third,
  });
  if (error) {
    const missing = unavailable(error);
    if (missing) return missing;
    console.error("[social_competition_finalize] failed", {
      code: error.code ?? null,
      message: error.message.slice(0, 120),
    });
    throw new Error(
      "Results were not finalized and no reward was acknowledged. Check the entries and retry.",
    );
  }
  return {
    ok: true as const,
    data: z.object({ saved: z.literal(true), places: z.number().int().min(1).max(3) }).parse(data),
  };
}
