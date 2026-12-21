import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { authorizeInitialOwner } from "./first-admin";
import { installationTransport, inspectMigrationTarget } from "./migration.server";
import { sqlLiteral, ledgerSetupSql } from "./migration-engine";
import { installationPackage } from "./installation-package";
export async function requireInitialOwner(client: SupabaseClient<Database>, userId: string) {
  const { data, error } = await client.auth.getUser();
  if (error || data.user?.id !== userId || data.user?.is_anonymous)
    throw new Error("Sign in with the verified installation owner account.");
  authorizeInitialOwner({
    mode: process.env["YAARZO_INSTALLATION_MODE"],
    userId,
    ownerId: process.env["YAARZO_INSTALL_OWNER_USER_ID"],
    confirmed: !!data.user.email_confirmed_at,
  });
}
export async function bootstrapInitialAdministrator(userId: string) {
  if (!installationPackage.ready)
    throw new Error(
      "Complete and verify the database installation package before creating administrator permissions.",
    );
  const transport = installationTransport();
  const state = await inspectMigrationTarget(transport);
  if (
    state.locked ||
    installationPackage.migrations.some(
      (m) =>
        !state.ledger.some(
          (e) => e.migration_id === m.id && e.status === "applied" && e.checksum === m.checksum,
        ),
    )
  )
    throw new Error("Database installation is incomplete or locked.");
  await transport(ledgerSetupSql, false);
  await transport(
    `DO $first_admin$
DECLARE initial uuid;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('yaarzo:installation')) THEN RAISE EXCEPTION 'Installation is already running'; END IF;
 IF EXISTS(SELECT 1 FROM public.system_runtime_settings WHERE key='installer' AND coalesce((value->>'locked')::boolean,false)) THEN RAISE EXCEPTION 'Installer locked'; END IF;
 SELECT user_id INTO initial FROM yaarzo_installation.bootstrap WHERE id=true FOR UPDATE;
 IF initial IS NOT NULL AND initial<>${sqlLiteral(userId)}::uuid THEN RAISE EXCEPTION 'Administrator bootstrap already completed'; END IF;
 IF initial IS NULL AND (EXISTS(SELECT 1 FROM public.user_roles WHERE role='admin') OR EXISTS(SELECT 1 FROM public.system_config_admins)) THEN RAISE EXCEPTION 'An administrator already exists; no takeover allowed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=${sqlLiteral(userId)}::uuid AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Confirmed account required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=${sqlLiteral(userId)}::uuid) THEN RAISE EXCEPTION 'Profile lifecycle dependency missing'; END IF;
 INSERT INTO public.user_roles(user_id,role) SELECT ${sqlLiteral(userId)}::uuid,'admin' WHERE NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=${sqlLiteral(userId)}::uuid AND role='admin');
 INSERT INTO public.system_config_admins(user_id) VALUES(${sqlLiteral(userId)}::uuid) ON CONFLICT DO NOTHING;
 PERFORM set_config('request.jwt.claim.sub',${sqlLiteral(userId)},true);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',${sqlLiteral(userId)},'role','authenticated')::text,true);
 IF public.system_is_config_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Administrator authorization verification failed'; END IF;
 INSERT INTO yaarzo_installation.bootstrap(id,user_id) VALUES(true,${sqlLiteral(userId)}::uuid) ON CONFLICT(id) DO NOTHING;
 INSERT INTO public.system_configuration_audit(administrator_id,action,integration_identifier,changed_names,success) VALUES(${sqlLiteral(userId)}::uuid,'first_admin','installer',ARRAY['administrator_permissions'],true);
END $first_admin$;`,
    false,
  );
  return {
    message: "The confirmed installation owner now has verified administrator permissions.",
  };
}
