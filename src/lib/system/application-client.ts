// App-owned adapter; generated Supabase files remain untouched.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { brokeredPreviewStorage } from "@/integrations/supabase/previewAuthStorage";
import { resolveDeployment } from "./deployment";
function createApplicationClient() {
  const config = resolveDeployment({
    mode: import.meta.env["VITE_YAARZO_INSTALLATION_MODE"],
    url: import.meta.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"],
    publishableKey: import.meta.env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"],
  });
  if (!config.configured)
    throw new Error("Your hosting connection has not been configured. Open installation setup.");
  return createClient<Database>(config.url, config.publishableKey, {
    auth: { storage: brokeredPreviewStorage(), persistSession: true, autoRefreshToken: true },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (
          config.publishableKey.startsWith("sb_") &&
          headers.get("Authorization") === `Bearer ${config.publishableKey}`
        )
          headers.delete("Authorization");
        headers.set("apikey", config.publishableKey);
        return fetch(input, { ...init, headers });
      },
    },
  });
}
let client: ReturnType<typeof createApplicationClient> | undefined;
export const supabase = new Proxy({} as ReturnType<typeof createApplicationClient>, {
  get(_, property) {
    client ??= createApplicationClient();
    return Reflect.get(client, property, client);
  },
});
