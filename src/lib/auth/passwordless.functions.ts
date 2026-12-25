import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createServerFn } from "@tanstack/react-start";
import { getRequest, getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { passwordlessRegistrationSchema } from "./identity";
import { validateProfileImage } from "@/lib/chat/profile-assets";

export const createPasswordlessAccount = createServerFn({ method: "POST" })
  .inputValidator((value: unknown) => {
    if (!(value instanceof FormData)) throw new Error("Check your account details.");
    passwordlessRegistrationSchema.parse({ username: value.get("username"), email: value.get("email"), ...(value.get("gender") ? { gender: value.get("gender") } : {}) });
    const file = value.get("file");
    if (file instanceof File && file.size) {
      const invalid = validateProfileImage(file.type, file.size);
      if (invalid) throw new Error(invalid);
    }
    return value;
  })
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { beginPasswordlessSignup } = await import("./passwordless.server");
    const origin = new URL(getRequestHeader("origin") || getRequest().url).origin;
    return beginPasswordlessSignup(data, origin);
  });

export const completeSignupPicture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { finishSignupAvatar } = await import("./passwordless.server");
    await finishSignupAvatar(context.userId);
    return { ok: true };
  });
