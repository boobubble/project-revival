import { PROTECTED_PROJECT, projectReference } from "./contracts";
export type Migration = {
  id: string;
  version: number;
  checksum: string;
  dependencies: string[];
  sql: string;
};
export type LedgerEntry = {
  migration_id: string;
  version: number;
  checksum: string;
  status: "running" | "applied" | "failed";
  error_code?: string | null;
};
export type SchemaState = { tables: string[]; ledger: LedgerEntry[]; locked: boolean };
export type SqlTransport = (query: string, readOnly: boolean) => Promise<unknown>;
export function sqlLiteral(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}
export function assertIndependentTarget(
  mode: string | undefined,
  url: string,
  expected: string | undefined,
) {
  const reference = projectReference(url);
  if (
    mode !== "independent" ||
    !reference ||
    reference === PROTECTED_PROJECT ||
    reference !== expected
  )
    throw new Error(
      "Installation is only allowed on the explicitly bound independent customer project. LIVE is protected.",
    );
  return reference;
}
export async function checksum(sql: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sql))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function migrationPlan(migrations: Migration[], state: SchemaState) {
  if (state.locked) throw new Error("Installer locked. Use authorized reconfiguration.");
  const ids = new Set<string>(),
    versions = new Set<number>(),
    ordered: Migration[] = [];
  for (const m of [...migrations].sort((a, b) => a.version - b.version)) {
    if (
      !/^[a-z0-9_]{3,80}$/.test(m.id) ||
      !Number.isSafeInteger(m.version) ||
      m.version < 1 ||
      ids.has(m.id) ||
      versions.has(m.version)
    )
      throw new Error("Invalid or duplicate migration identifier/version.");
    if ((await checksum(m.sql)) !== m.checksum)
      throw new Error("Migration checksum does not match the packaged SQL.");
    if (m.dependencies.some((id) => !ids.has(id)))
      throw new Error("Migration dependency ordering is invalid.");
    ids.add(m.id);
    versions.add(m.version);
    ordered.push(m);
  }
  for (const entry of state.ledger) {
    const m = ordered.find((v) => v.id === entry.migration_id);
    if (!m || m.version !== entry.version || m.checksum !== entry.checksum)
      throw new Error(
        "Installed migration history conflicts with this package. Nothing will be overwritten.",
      );
  }
  if (state.tables.length && !state.ledger.some((e) => e.status === "applied"))
    throw new Error(
      "Existing application tables have no trusted migration history. Review conflicts; no reset or automatic adoption is allowed.",
    );
  const applied = new Set(
    state.ledger.filter((e) => e.status === "applied").map((e) => e.migration_id),
  );
  if (
    state.ledger.some(
      (e) =>
        e.status === "applied" &&
        ordered.find((m) => m.id === e.migration_id)?.dependencies.some((d) => !applied.has(d)),
    )
  )
    throw new Error("Installed migration dependencies are incomplete.");
  return ordered.filter((m) => !applied.has(m.id));
}
export const ledgerSetupSql = `CREATE SCHEMA IF NOT EXISTS yaarzo_installation;
REVOKE ALL ON SCHEMA yaarzo_installation FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA yaarzo_installation TO service_role;
CREATE TABLE IF NOT EXISTS yaarzo_installation.migrations (
 migration_id text PRIMARY KEY, version integer NOT NULL UNIQUE, checksum text NOT NULL,
 status text NOT NULL CHECK(status IN ('running','applied','failed')),
 started_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 error_code text, attempts integer NOT NULL DEFAULT 1
);
REVOKE ALL ON yaarzo_installation.migrations FROM PUBLIC,anon,authenticated;
GRANT ALL ON yaarzo_installation.migrations TO service_role;
ALTER TABLE yaarzo_installation.migrations ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS yaarzo_installation.bootstrap (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), user_id uuid NOT NULL UNIQUE,
 completed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON yaarzo_installation.bootstrap FROM PUBLIC,anon,authenticated;
GRANT ALL ON yaarzo_installation.bootstrap TO service_role;
ALTER TABLE yaarzo_installation.bootstrap ENABLE ROW LEVEL SECURITY;`;
export function migrationTransaction(m: Migration, expectedTables: string[]) {
  const preflight = expectedTables.map(sqlLiteral).join(",") || "''";
  return `DO $yaarzo_migration$
DECLARE existing yaarzo_installation.migrations; unexpected boolean;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('yaarzo:installation')) THEN RAISE EXCEPTION 'Installation is already running'; END IF;
 SELECT * INTO existing FROM yaarzo_installation.migrations WHERE migration_id=${sqlLiteral(m.id)} FOR UPDATE;
 IF FOUND AND (existing.checksum<>${sqlLiteral(m.checksum)} OR existing.version<>${m.version}) THEN RAISE EXCEPTION 'Migration checksum conflict'; END IF;
 IF existing.status='applied' THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM yaarzo_installation.migrations WHERE status='applied') THEN
  SELECT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname NOT IN (${preflight})) INTO unexpected;
  IF unexpected THEN RAISE EXCEPTION 'Unexpected application tables'; END IF;
 ELSIF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r') THEN RAISE EXCEPTION 'Existing application tables have no migration history'; END IF;
 ${m.dependencies.length ? `IF (SELECT count(*) FROM yaarzo_installation.migrations WHERE migration_id IN (${m.dependencies.map(sqlLiteral).join(",")}) AND status='applied')<>${m.dependencies.length} THEN RAISE EXCEPTION 'Missing migration dependencies'; END IF;` : ""}
 INSERT INTO yaarzo_installation.migrations(migration_id,version,checksum,status) VALUES(${sqlLiteral(m.id)},${m.version},${sqlLiteral(m.checksum)},'running') ON CONFLICT(migration_id) DO UPDATE SET status='running',started_at=now(),completed_at=NULL,error_code=NULL,attempts=yaarzo_installation.migrations.attempts+1;
 BEGIN
  EXECUTE ${sqlLiteral(m.sql)};
  UPDATE yaarzo_installation.migrations SET status='applied',completed_at=now(),error_code=NULL WHERE migration_id=${sqlLiteral(m.id)};
 EXCEPTION WHEN OTHERS THEN
  UPDATE yaarzo_installation.migrations SET status='failed',completed_at=now(),error_code=SQLSTATE WHERE migration_id=${sqlLiteral(m.id)};
 END;
END $yaarzo_migration$;`;
}
export async function executeMigrationPlan(
  transport: SqlTransport,
  migrations: Migration[],
  state: SchemaState,
  expectedTables: string[],
) {
  const pending = await migrationPlan(migrations, state);
  if (!pending.length) return { applied: [] as string[], pending: 0 };
  await transport(ledgerSetupSql, false);
  const applied: string[] = [];
  for (const m of pending) {
    await transport(migrationTransaction(m, expectedTables), false);
    const result = (await transport(
      `SELECT migration_id,version,checksum,status,error_code FROM yaarzo_installation.migrations WHERE migration_id=${sqlLiteral(m.id)};`,
      true,
    )) as LedgerEntry[];
    const entry = result.find((e) => e.migration_id === m.id);
    if (entry?.status !== "applied" || entry.checksum !== m.checksum)
      throw new Error(
        "Migration did not complete. Its changes were rolled back; retry the same package after resolving the requirement.",
      );
    applied.push(m.id);
  }
  return { applied, pending: 0 };
}
