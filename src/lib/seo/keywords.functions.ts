import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { keywordQuery, keywordCommand, researchInput } from "./keywords.schemas";
export const getKeywords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => keywordQuery.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadKeywords } = await import("./keywords.server");
    return loadKeywords(context.supabase, data);
  });
export const saveKeyword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => keywordCommand.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { commandKeywords } = await import("./keywords.server");
    return commandKeywords(context.supabase, data);
  });
export const startKeywordCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => researchInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { createResearch } = await import("./keywords.server");
    return createResearch(context.supabase, data);
  });
export const getKeywordTasks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ campaign: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadResearchTasks } = await import("./keywords.server");
    return loadResearchTasks(context.supabase, data.campaign);
  });
