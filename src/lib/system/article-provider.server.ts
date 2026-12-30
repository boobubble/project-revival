import { z } from "zod";
import type { SeoClient } from "@/lib/seo/seo.server";
import { providerSettingsInput, type ArticleProvider } from "@/lib/seo-studio/article";
import { requireConfigurationAdmin, commit } from "./configuration.server";
const settingsSchema = z.object({ models: z.array(z.string()).max(50), defaultModel: z.string() });
export async function readArticleModelSettings(client: SeoClient, provider: ArticleProvider) {
  await requireConfigurationAdmin(client);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("system_integrations")
    .select("public_configuration,version")
    .eq("identifier", `seo_article_${provider}`)
    .maybeSingle();
  if (error) throw new Error("Private provider model settings could not load.");
  if (!data) return null;
  return { ...settingsSchema.parse(data.public_configuration), version: data.version };
}
export async function saveArticleModelSettings(
  client: SeoClient,
  actor: string,
  input: z.infer<typeof providerSettingsInput>,
) {
  await requireConfigurationAdmin(client);
  const data = providerSettingsInput.parse(input);
  if (data.provider === "scalemax")
    throw new Error("Configure ScaleMax SEO explicitly under AI Social Engine settings.");
  await commit(
    actor,
    "save_integration",
    `seo_article_${data.provider}`,
    { enabled: true, models: [...new Set(data.models)], defaultModel: data.defaultModel },
    data.expectedVersion,
    "pending",
  );
  return { saved: true };
}
