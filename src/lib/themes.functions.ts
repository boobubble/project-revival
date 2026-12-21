import { createServerFn } from "@tanstack/react-start";
import { getCookie, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { themeDefaultsSchema, themeSchema, validTheme, themeConfigKeys } from "./themes";
export const getThemeBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { readThemeDefaults } = await import("./themes.server");
  return {
    ...(await readThemeDefaults()),
    personal: {
      public: validTheme(getCookie("yz_theme_public")),
      application: validTheme(getCookie("yz_theme_application")),
    },
  };
});
export const getUserTheme = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const result = await context.supabase
      .from("social_preferences")
      .select("settings")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (result.error) throw new Error("Your theme could not be loaded.");
    const settings = result.data?.settings;
    return {
      theme: validTheme(
        settings && typeof settings === "object" && !Array.isArray(settings)
          ? settings["yaarzo_theme_application"]
          : null,
      ),
    };
  });
export const saveUserTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => themeSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { mergeVerifiedUserPreferences } = await import("./themes.server");
    await mergeVerifiedUserPreferences(context.supabase, context.userId, {
      yaarzo_theme_application: data,
    });
    return { saved: true as const };
  });
export const getAdminThemeDefaults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { readThemeDefaults } = await import("./themes.server");
    return readThemeDefaults();
  });
export const saveAdminThemeDefaults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => themeDefaultsSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social/social.server");
    await requirePlatformAdmin(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("social_configuration").upsert(
      [
        { key: themeConfigKeys.public, value: data.public === "light", updated_by: context.userId },
        {
          key: themeConfigKeys.application,
          value: data.application === "light",
          updated_by: context.userId,
        },
      ],
      { onConflict: "key" },
    );
    if (saved.error) throw new Error("Default themes could not be saved. Please retry.");
    return { saved: true as const, defaults: data };
  });
