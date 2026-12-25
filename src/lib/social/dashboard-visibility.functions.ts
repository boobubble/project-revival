import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  dashboardVisibilitySchema,
  dashboardVisibilityChanges,
  defaultDashboardVisibility,
} from "./dashboard-visibility";
type VisibilityRpc = {
  rpc: (
    name: "dashboard_get_visibility" | "dashboard_set_visibility",
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: unknown }>;
};

export const loadDashboardVisibility = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { resolveActor } = await import("@/lib/chat/chat.server");
  const actor = await resolveActor(false);
  if (actor.kind === "none") return defaultDashboardVisibility;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as unknown as VisibilityRpc).rpc(
    "dashboard_get_visibility",
    { _user_id: actor.userId, _guest_id: actor.guestId },
  );
  if (error) throw new Error("Dashboard sections could not be loaded.");
  return dashboardVisibilitySchema.parse(data);
});
export const saveDashboardVisibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(dashboardVisibilityChanges)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await (supabaseAdmin as unknown as VisibilityRpc).rpc(
      "dashboard_set_visibility",
      { _user_id: context.userId, _guest_id: null, _changes: data },
    );
    if (result.error) throw new Error("Dashboard preferences were not saved. Please retry.");
    return dashboardVisibilitySchema.parse(result.data);
  });
