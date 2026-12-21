import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const inspectCustomerDatabase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requireInitialOwner } = await import("./first-admin.server");
    await requireInitialOwner(context.supabase, context.userId);
    const { installationPackage } = await import("./installation-package");
    if (!process.env["YAARZO_INSTALLATION_MANAGEMENT_TOKEN"])
      return {
        ready: false,
        tableCount: null,
        applied: 0,
        locked: false,
        missingPermission: true,
        unresolved: installationPackage.unresolved,
        counts: installationPackage.counts,
      };
    const { installationTransport, inspectMigrationTarget } = await import("./migration.server");
    const state = await inspectMigrationTarget(installationTransport());
    return {
      ready: installationPackage.ready,
      tableCount: state.tables.length,
      applied: state.ledger.filter((e) => e.status === "applied").length,
      locked: state.locked,
      missingPermission: false,
      unresolved: installationPackage.unresolved,
      counts: installationPackage.counts,
    };
  });
export const installCustomerDatabase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requireInitialOwner } = await import("./first-admin.server");
    await requireInitialOwner(context.supabase, context.userId);
    const { runCustomerInstallation } = await import("./migration.server");
    return runCustomerInstallation();
  });
export const completeFirstAdministrator = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requireInitialOwner, bootstrapInitialAdministrator } =
      await import("./first-admin.server");
    await requireInitialOwner(context.supabase, context.userId);
    return bootstrapInitialAdministrator(context.userId);
  });
