import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { defaultsFromRows, darkDefaults, mergePreferences, themeConfigKeys } from "./themes";
export async function readThemeDefaults() {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("social_configuration")
      .select("key,value")
      .in("key", Object.values(themeConfigKeys));
    return { defaults: error ? darkDefaults : defaultsFromRows(data ?? []), available: !error };
  } catch {
    return { defaults: darkDefaults, available: false };
  }
}
/** Actor is the verified middleware user. CAS preserves concurrent notification and theme edits. */
export async function mergeVerifiedUserPreferences(
  client: SupabaseClient<Database>,
  userId: string,
  patch: Record<string, unknown>,
) {
  const restricted = await client.rpc("social_caller_banned");
  if (restricted.error || restricted.data !== false)
    throw new Error("Settings cannot be saved for this account.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await supabaseAdmin
      .from("social_preferences")
      .select("settings,updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (current.error) throw new Error("Your settings could not be loaded.");
    const settings = mergePreferences(current.data?.settings, patch) as NonNullable<Json>;
    if (!current.data) {
      const inserted = await supabaseAdmin
        .from("social_preferences")
        .insert({ user_id: userId, settings })
        .select("user_id");
      if (!inserted.error) return;
      if (inserted.error.code === "23505") continue;
      throw new Error("Your settings could not be saved.");
    }
    const saved = await supabaseAdmin
      .from("social_preferences")
      .update({ settings })
      .eq("user_id", userId)
      .eq("updated_at", current.data.updated_at)
      .select("user_id");
    if (saved.error) throw new Error("Your settings could not be saved.");
    if (saved.data?.length) return;
  }
  throw new Error("Your settings changed elsewhere. Please try again.");
}
