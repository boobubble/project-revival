import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

const totalSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

/** The existing RPC checks current profile visibility before aggregating the ledger.
 * Never read another member's transaction history or use the service-role client. */
export async function loadVisibleXp(client: SupabaseClient<Database>, ids: string[]) {
  const unique = [...new Set(ids)];
  const result: { id: string; xp: number | null }[] = [];
  // Bound outbound concurrency and row count at the server function's validator.
  for (let offset = 0; offset < unique.length; offset += 4) {
    const batch = await Promise.all(
      unique.slice(offset, offset + 4).map(async (id) => {
        const { data, error } = await client.rpc("social_visible_xp", { _profile_id: id });
        const parsed = totalSchema.safeParse(data);
        return { id, xp: !error && parsed.success ? parsed.data : null };
      }),
    );
    result.push(...batch);
  }
  return result;
}
