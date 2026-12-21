import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { base64ToBytes, faviconUploadSchema } from "./favicon";

export const getFaviconState = createServerFn({ method: "GET" }).handler(async () => {
  const { readFaviconState } = await import("./favicon.server");
  return readFaviconState();
});
export const getAdminFavicon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { readFaviconState } = await import("./favicon.server");
    return readFaviconState();
  });
export const saveAdminFavicon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => faviconUploadSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { saveFavicon } = await import("./favicon.server");
    return saveFavicon(base64ToBytes(data.png), context.userId);
  });
export const resetAdminFavicon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { resetFavicon } = await import("./favicon.server");
    return resetFavicon(context.userId);
  });
