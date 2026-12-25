import { createServerFn } from "@tanstack/react-start";
import { getCookie, deleteCookie, setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const completeGuestConversion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { GUEST_COOKIE, sha256Hex } = await import("@/lib/chat/chat.server");
    const token = getCookie(GUEST_COOKIE);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return { linked: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.rpc("chat_convert_guest_account", {
      _token_hash: await sha256Hex(token),
      _user_id: context.userId,
    });
    if (error)
      throw new Error(
        "Your account is signed in, but guest conversations could not be transferred. Existing messages are retained.",
      );
    const { z } = await import("zod");
    const result = z.object({ linked: z.boolean() }).parse(data);
    if (result.linked) deleteCookie(GUEST_COOKIE, { path: "/", secure: true, sameSite: "none" });
    return result;
  });
