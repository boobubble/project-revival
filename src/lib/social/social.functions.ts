import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { actionSchema, pageInputSchema } from "./contracts";
export const getSocialPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => pageInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadSocialPage } = await import("./social.server");
    return loadSocialPage(context.supabase, context.userId, data);
  });
export const changeSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => actionSchema.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (data.action === "preferences") {
      const { mergeVerifiedUserPreferences } = await import("../themes.server");
      await mergeVerifiedUserPreferences(context.supabase, context.userId, data.preferences ?? {});
      return { ok: true as const, data: { id: null, saved: true as const }, backgroundSaved: null };
    }
    const { executeSocialAction } = await import("./social.server");
    return executeSocialAction(context.supabase, data);
  });
export const getCompetitionProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadCompetitionProgress } = await import("./social.server");
    return loadCompetitionProgress(context.supabase);
  });
