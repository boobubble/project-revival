import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { providerCanStart, socialProviderSchema } from "./social-login";

export const getSocialLoginAvailability = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  const { readProviderAvailability } = await import("./social-login.server");
  return readProviderAvailability();
});
export const checkSocialLoginInitiation = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => socialProviderSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { readProviderAvailability } = await import("./social-login.server");
    return { allowed: providerCanStart(await readProviderAvailability(), data) };
  });
export const getAdminSocialLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { readProviderAvailability } = await import("./social-login.server");
    return { ...(await readProviderAvailability()), canConfigure: false as const };
  });
