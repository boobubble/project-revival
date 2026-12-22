import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { logoUploadSchema } from "./branding";
import { base64ToBytes } from "./favicon";

export const getLogoState = createServerFn({ method: "GET" }).handler(async () => {
  const { readLogoState } = await import("./branding.server");
  return readLogoState();
});
export const getBrandingAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { readLogoState } = await import("./branding.server");
    return { canPreview: true as const, canSave: true as const, logo: await readLogoState() };
  });
export const saveAdminLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => logoUploadSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { saveLogo } = await import("./branding.server");
    return saveLogo(base64ToBytes(data.image), context.userId);
  });
export const resetAdminLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { resetLogo } = await import("./branding.server");
    return resetLogo(context.userId);
  });
