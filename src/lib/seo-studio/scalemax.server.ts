import { z } from "zod";
import type { SeoClient } from "@/lib/seo/seo.server";
import { requireSeoAdmin } from "@/lib/seo/seo.server";
import { requireConfigurationAdmin } from "@/lib/system/configuration.server";
import {
  discover,
  scaleMaxStructured,
  SocialProviderError,
} from "@/lib/ai-social/providers.server";
import { configSchema } from "@/lib/ai-social/contracts";
type Rpc = {
  rpc: (n: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};
async function call(client: SeoClient, n: string, a: Record<string, unknown>) {
  const r = await (client as unknown as Rpc).rpc(n, a);
  if (r.error)
    throw new Error(
      "ScaleMax SEO requires installed AI contracts and explicit administrator configuration.",
    );
  return r.data;
}
export async function scaleMaxSeoConfiguration(client: SeoClient) {
  await requireSeoAdmin(client);
  await requireConfigurationAdmin(client);
  const data = z
    .object({ master: z.boolean(), configs: z.array(configSchema) })
    .parse(await call(client, "ai_social_snapshot", { _admin: true, _persona: null }));
  const config = data.configs.find((c) => c.feature === "seo");
  if (!data.master || !config?.enabled || config.provider !== "scalemax")
    throw new Error("ScaleMax SEO is disabled. Enable its explicit feature configuration first.");
  return config;
}
export async function scaleMaxSeoStream(
  client: SeoClient,
  model: string,
  instructions: string,
  content: string,
  schema: object,
) {
  const config = await scaleMaxSeoConfiguration(client);
  if (config.model !== model || !(await discover("scalemax")).includes(model))
    throw new Error("Choose the exact administrator-configured ScaleMax SEO model.");
  const actor = (await client.auth.getUser()).data.user?.id;
  if (!actor) throw new Error("Administrator sign-in required.");
  const begin = z.object({ id: z.string().uuid() }).parse(
    await call(client, "ai_social_begin", {
      _payload: {
        feature: "seo",
        prompt: "SEO Studio specialist assignment",
        language: "English",
        tone: "Evidence-based",
        category: "SEO Studio",
        variations: 1,
        requestId: crypto.randomUUID(),
        consent: true,
        profileId: null,
        conversationId: null,
        sourceId: null,
      },
    }),
  );
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let result;
  try {
    result = await scaleMaxStructured(model, instructions, content, schema, config.maxTokens);
  } catch (error) {
    const typed =
      error instanceof SocialProviderError ? error : new SocialProviderError("unavailable", true);
    await call(supabaseAdmin, "ai_social_finish", {
      _actor: actor,
      _id: begin.id,
      _output: {},
      _error: typed.code,
      _ambiguous: typed.ambiguous,
    });
    throw typed;
  }
  const finish = z.object({ status: z.string() }).parse(
    await call(supabaseAdmin, "ai_social_finish", {
      _actor: actor,
      _id: begin.id,
      _output: {
        variations: ["SEO specialist result retained in its original Studio run."],
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
      _error: null,
      _ambiguous: true,
    }),
  );
  if (finish.status !== "completed")
    throw new Error("ScaleMax SEO permission changed; no result may advance.");
  return (async function* () {
    yield { type: "response.output_text.delta" as const, delta: result.text };
    yield { type: "response.completed" as const, response: { status: "completed" as const } };
  })();
}
