import expectedSchema from "./installation-package/expected-schema.json";
import inspectionSql from "./schema-inspection.sql?raw";
import { verifySchema, type VerifiedSchema } from "./schema-verification";
import { installationPackage, migrationFiles } from "./installation-package";
import {
  assertIndependentTarget,
  executeMigrationPlan,
  sqlLiteral,
  type Migration,
  type SchemaState,
  type SqlTransport,
  type LedgerEntry,
} from "./migration-engine";
import { applicationTables } from "./schema-manifest";
export function installationTransport(fetcher: typeof fetch = fetch): SqlTransport {
  const reference = assertIndependentTarget(
    process.env["YAARZO_INSTALLATION_MODE"],
    process.env["SUPABASE_URL"] ?? "",
    process.env["YAARZO_INSTALLATION_PROJECT_REF"],
  );
  const token = process.env["YAARZO_INSTALLATION_MANAGEMENT_TOKEN"];
  if (!token)
    throw new Error(
      "Ask your hosting operator to add the private installation permission for this customer project.",
    );
  return async (query, readOnly) => {
    const response = await fetcher(
      `https://api.supabase.com/v1/projects/${reference}/database/query`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query, read_only: readOnly }),
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(
        "The customer database operation was not confirmed. Check installation permissions and retry; no reset was requested.",
      );
    }
    return response.json();
  };
}
export async function inspectMigrationTarget(transport: SqlTransport): Promise<SchemaState> {
  const rows = (await transport(
    "SELECT c.relname AS name FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;",
    true,
  )) as { name: string }[];
  const probe = (await transport(
    "SELECT pg_catalog.to_regclass('yaarzo_installation.migrations') IS NOT NULL AS ledger, pg_catalog.to_regclass('public.system_runtime_settings') IS NOT NULL AS settings;",
    true,
  )) as { ledger: boolean; settings: boolean }[];
  const ledger = probe[0]?.ledger
    ? ((await transport(
        "SELECT migration_id,version,checksum,status,error_code FROM yaarzo_installation.migrations ORDER BY version;",
        true,
      )) as LedgerEntry[])
    : [];
  const lock = probe[0]?.settings
    ? ((await transport(
        "SELECT coalesce((value->>'locked')::boolean,false) AS locked FROM public.system_runtime_settings WHERE key='installer';",
        true,
      )) as { locked: boolean }[])
    : [];
  return { tables: rows.map((r) => r.name), ledger, locked: lock[0]?.locked === true };
}
export async function packageMigrations(): Promise<Migration[]> {
  const result: Migration[] = [];
  for (const m of installationPackage.migrations) {
    const loader = migrationFiles[m.id as keyof typeof migrationFiles];
    if (!loader) throw new Error("Migration file is missing.");
    result.push({ ...m, sql: (await loader()).default });
  }
  return result;
}
export async function runCustomerInstallation() {
  // Never execute an incomplete reconstruction or silently certify unverified security.
  if (!installationPackage.ready || installationPackage.unresolved.length)
    throw new Error(
      "The installation package has unresolved verified dependencies. Database installation is blocked; existing data was not changed.",
    );
  const transport = installationTransport();
  const state = await inspectMigrationTarget(transport);
  const prerequisites = (await transport(
    "SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_extension WHERE extname='pgcrypto') AS crypto, pg_catalog.to_regclass('auth.users') IS NOT NULL AS auth, pg_catalog.to_regclass('storage.objects') IS NOT NULL AS storage;",
    true,
  )) as { crypto: boolean; auth: boolean; storage: boolean }[];
  if (!prerequisites[0]?.crypto || !prerequisites[0]?.auth || !prerequisites[0]?.storage)
    throw new Error(
      "Required Supabase Auth, storage or encryption extension is unavailable. No migrations were run.",
    );
  const result = await executeMigrationPlan(transport, await packageMigrations(), state, [
    ...applicationTables,
  ]);
  const reference = assertIndependentTarget(
    process.env["YAARZO_INSTALLATION_MODE"],
    process.env["SUPABASE_URL"] ?? "",
    process.env["YAARZO_INSTALLATION_PROJECT_REF"],
  );
  await transport(
    `UPDATE public.system_runtime_settings SET value=value||jsonb_build_object('bindingProject',${sqlLiteral(reference)}) WHERE key='installer';`,
    false,
  );
  const verified = await inspectInstalledSchema(transport);
  if (!verified.ready)
    throw new Error(
      "Database verification found missing or conflicting objects. Installation remains incomplete.",
    );
  return { ...result, verified: true };
}
export async function inspectInstalledSchema(transport: SqlTransport) {
  const rows = (await transport(inspectionSql, true)) as { schema: VerifiedSchema }[];
  if (!rows[0]?.schema) throw new Error("Schema verification did not return a result.");
  return verifySchema(expectedSchema, rows[0].schema);
}
