import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { articleInput, articleCampaignInput, providerSettingsInput } from "./article";
export const getArticleProviders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ test: z.boolean().default(false) }).parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { articleProviderStatus } = await import("./providers.server");
    return articleProviderStatus(context.supabase, data.test);
  });
export const generateArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => articleInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { prepareArticle } = await import("./article.server");
    return prepareArticle(context.supabase, data);
  });
export const resumeArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => articleCampaignInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { continueArticle } = await import("./article.server");
    return continueArticle(context.supabase, data.campaign);
  });
export const saveArticleProviderModels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => providerSettingsInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { saveArticleModelSettings } = await import("@/lib/system/article-provider.server");
    return saveArticleModelSettings(context.supabase, context.userId, data);
  });
