import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { loginSchema, usernameSchema } from "./identity";

export const checkUsername = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => usernameSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { usernameAvailability } = await import("./identity.server");
    return usernameAvailability(data);
  });
export const signInUsername = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => loginSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { usernameLogin } = await import("./identity.server");
    return usernameLogin(data);
  });

export const checkOwnUsername = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => usernameSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const own = await context.supabase.from("profiles").select("username").eq("id", context.userId).single();
    if (own.error) throw new Error("Your profile could not be checked.");
    if (own.data.username?.toLowerCase() === data) return { available: true };
    const { usernameAvailability } = await import("./identity.server");
    return usernameAvailability(data);
  });
