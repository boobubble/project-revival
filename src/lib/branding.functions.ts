import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getBrandingAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    return {
      canPreview: true as const,
      canSave: false as const,
      message:
        "Global logo saving needs separately approved branding settings and logo-only storage. Nothing is uploaded or saved from this preview.",
    };
  });
