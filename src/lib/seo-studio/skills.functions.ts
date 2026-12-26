import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { skillSaveInput } from "./skills";
export const getSkillLibrary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadSkillLibrary } = await import("./skills.server");
    return loadSkillLibrary(context.supabase);
  });
export const saveSkillLibrary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => skillSaveInput.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { saveSkillRevision } = await import("./skills.server");
    await saveSkillRevision(context.supabase, data);
    return { saved: true };
  });
