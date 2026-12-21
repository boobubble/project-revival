// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  checksum,
  executeMigrationPlan,
  migrationTransaction,
  ledgerSetupSql,
  type Migration,
  type SqlTransport,
} from "@/lib/system/migration-engine";
let db: PGlite;
const transport: SqlTransport = async (query, readOnly) => {
  if (readOnly) return (await db.query(query)).rows;
  return db.exec(query);
};
async function item(
  id: string,
  version: number,
  sql: string,
  dependencies: string[] = [],
): Promise<Migration> {
  return { id, version, sql, dependencies, checksum: await checksum(sql) };
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;");
});
afterAll(async () => await db.close());
describe("real embedded PostgreSQL transaction/ledger regression (not Supabase E2E)", () => {
  it("creates private ledger with RLS and no authenticated privileges", async () => {
    await db.exec(ledgerSetupSql);
    const result = await db.query<{ rls: boolean; privilege: boolean }>(
      "SELECT c.relrowsecurity AS rls, has_table_privilege('authenticated','yaarzo_installation.migrations','SELECT') AS privilege FROM pg_class c WHERE c.oid='yaarzo_installation.migrations'::regclass;",
    );
    expect(result.rows[0]).toEqual({ rls: true, privilege: false });
  });
  it("installs a fixture migration, records applied checksum, and prevents duplicate execution", async () => {
    const m = await item(
      "fixture_base",
      1,
      "CREATE TABLE public.installation_fixture(id integer PRIMARY KEY); ALTER TABLE public.installation_fixture ENABLE ROW LEVEL SECURITY;",
    );
    const result = await executeMigrationPlan(
      transport,
      [m],
      { tables: [], ledger: [], locked: false },
      ["installation_fixture"],
    );
    expect(result.applied).toEqual([m.id]);
    await db.exec(migrationTransaction(m, ["installation_fixture"]));
    const r = await db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM yaarzo_installation.migrations WHERE migration_id='fixture_base' AND status='applied';",
    );
    expect(r.rows[0]?.count).toBe(1);
  });
  it("rolls back all partial DDL and records safe SQLSTATE on failure", async () => {
    const m = await item(
      "fixture_failure",
      2,
      "CREATE TABLE public.rollback_fixture(id integer); SELECT 1/0;",
      ["fixture_base"],
    );
    await db.exec(migrationTransaction(m, ["installation_fixture"]));
    const row = (
      await db.query<{ status: string; error_code: string }>(
        "SELECT status,error_code FROM yaarzo_installation.migrations WHERE migration_id='fixture_failure';",
      )
    ).rows[0];
    expect(row).toEqual({ status: "failed", error_code: "22012" });
    expect(
      (
        await db.query<{ present: boolean }>(
          "SELECT to_regclass('public.rollback_fixture') IS NOT NULL AS present;",
        )
      ).rows[0]?.present,
    ).toBe(false);
  });
  it("retries identical failed migration without creating duplicate ledger rows", async () => {
    const m = await item(
      "fixture_failure",
      2,
      "CREATE TABLE public.rollback_fixture(id integer); SELECT 1/0;",
      ["fixture_base"],
    );
    await db.exec(migrationTransaction(m, ["installation_fixture"]));
    expect(
      (
        await db.query<{ attempts: number }>(
          "SELECT attempts FROM yaarzo_installation.migrations WHERE migration_id='fixture_failure';",
        )
      ).rows[0]?.attempts,
    ).toBe(2);
  });
  it("rejects changed checksum at database boundary", async () => {
    const m = await item("fixture_base", 1, "CREATE TABLE public.evil_change(id integer);");
    await expect(db.exec(migrationTransaction(m, ["installation_fixture"]))).rejects.toThrow(
      "checksum conflict",
    );
    expect(
      (
        await db.query<{ present: boolean }>(
          "SELECT to_regclass('public.evil_change') IS NOT NULL AS present;",
        )
      ).rows[0]?.present,
    ).toBe(false);
  });
  it("rejects missing dependency at database boundary", async () => {
    const m = await item(
      "fixture_missing",
      3,
      "CREATE TABLE public.unreachable_fixture(id integer);",
      ["absent"],
    );
    await expect(db.exec(migrationTransaction(m, ["installation_fixture"]))).rejects.toThrow(
      "Missing migration dependencies",
    );
  });
  it("rejects untracked conflicting tables without resetting them", async () => {
    await db.exec("CREATE TABLE public.customer_existing(id integer);");
    const m = await item(
      "fixture_conflict",
      4,
      "CREATE TABLE public.conflict_fixture(id integer);",
      ["fixture_base"],
    );
    await expect(db.exec(migrationTransaction(m, ["installation_fixture"]))).rejects.toThrow(
      "Unexpected application tables",
    );
    expect(
      (
        await db.query<{ present: boolean }>(
          "SELECT to_regclass('public.customer_existing') IS NOT NULL AS present;",
        )
      ).rows[0]?.present,
    ).toBe(true);
  });
});
