import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { commandSchema, generationInput } from "./contracts";
export const getAiSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ admin: z.boolean(), persona: z.string().uuid().nullable() }).parse(v),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadSnapshot } = await import("./social.server");
    return loadSnapshot(context.supabase, data.admin, data.persona);
  });
export const changeAiSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => commandSchema.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { saveCommand } = await import("./social.server");
    return saveCommand(context.supabase, data);
  });
export const generateAiSocial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => generationInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { generateSocial } = await import("./social.server");
    return generateSocial(context.supabase, context.userId, data);
  });
export const testAiSocialProviders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { testProviders } = await import("./social.server");
    return testProviders(context.supabase);
  });
export const runAiSocialSchedules = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { runDue } = await import("./social.server");
    return runDue(context.supabase, context.userId);
  });
