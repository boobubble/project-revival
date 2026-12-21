import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireConfigurationAdmin } from "./configuration.server";
import { advanceInstallationSchema } from "./installation";
export const getInstallationStatus = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  const { publicInstallationStatus } = await import("./installation.server");
  return publicInstallationStatus();
});
export const inspectSystemInstallation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    await requireConfigurationAdmin(context.supabase);
    const { inspectInstallation } = await import("./installation.server");
    return inspectInstallation();
  });
export const advanceSystemInstallation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(advanceInstallationSchema)
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    await requireConfigurationAdmin(context.supabase);
    const { advanceInstallation } = await import("./installation.server");
    return advanceInstallation(context.userId, data);
  });
