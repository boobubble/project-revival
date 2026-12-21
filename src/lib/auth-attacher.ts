import { createMiddleware } from "@tanstack/react-start";
import { resolveDeployment } from "./system/deployment";
import { supabase } from "@/integrations/supabase/client";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const deployment = resolveDeployment({
      mode: import.meta.env["VITE_YAARZO_INSTALLATION_MODE"],
      url: import.meta.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"],
      publishableKey: import.meta.env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"],
    });
    if (!deployment.configured) return next({ headers: {} });
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  },
);
