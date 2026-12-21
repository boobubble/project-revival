import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  CHAT_THEME_PREFERENCE_KEY,
  chatThemeSchema,
  isChatThemeKey,
} from "./chat-themes";

export const getUserChatTheme = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const result = await context.supabase
      .from("social_preferences")
      .select("settings")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (result.error) throw new Error("Your chat theme could not be loaded.");
    const settings = result.data?.settings;
    const preference =
      settings && typeof settings === "object" && !Array.isArray(settings)
        ? settings[CHAT_THEME_PREFERENCE_KEY]
        : null;
    return { theme: isChatThemeKey(preference) ? preference : null };
  });

export const saveUserChatTheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => chatThemeSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { mergeVerifiedUserPreferences } = await import("./themes.server");
    await mergeVerifiedUserPreferences(context.supabase, context.userId, {
      [CHAT_THEME_PREFERENCE_KEY]: data,
    });
    return { saved: true as const, theme: data };
  });

