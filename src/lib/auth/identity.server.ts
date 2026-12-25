import { createClient } from "@supabase/supabase-js";
import { resolveDeployment } from "@/lib/system/deployment";
import { loginSchema, usernameSchema } from "./identity";

export async function usernameAvailability(username: string): Promise<{ available: boolean }> {
  const checked = usernameSchema.parse(username);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("yaarzo_private_username_available", { _username: checked });
  if (error) throw new Error("Username availability could not be checked. Please retry.");
  return { available: data === true };
}

/** Only successful credentials yield session tokens. The resolved email never leaves this handler. */
export async function usernameLogin(input: { identifier: string; password: string }) {
  const checked = loginSchema.parse(input);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const lookup = await supabaseAdmin.rpc("yaarzo_private_username_email", { _username: checked.identifier.toLowerCase() });
  if (lookup.error) return { ok: false as const, message: "Sign-in is unavailable. Please retry." };
  const config = resolveDeployment({
    mode: process.env["VITE_YAARZO_INSTALLATION_MODE"],
    url: process.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"],
    publishableKey: process.env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"],
  });
  if (!config.configured) return { ok: false as const, message: "Sign-in is unavailable. Please retry." };
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === `Bearer ${config.publishableKey}` && config.publishableKey.startsWith("sb_")) headers.delete("Authorization");
      headers.set("apikey", config.publishableKey);
      return fetch(url, { ...init, headers });
    } },
  });
  // Still call Auth for an unknown username, so both paths have the same generic outcome.
  const { data, error } = await client.auth.signInWithPassword({
    email: lookup.data || "unregistered-username@invalid.invalid", password: checked.password,
  });
  if (error || !data.session || !lookup.data)
    return { ok: false as const, message: "Email/username or password is incorrect, or your email is not yet confirmed." };
  return { ok: true as const, access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
