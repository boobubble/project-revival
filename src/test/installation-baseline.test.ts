// @vitest-environment node
// Synthetic empty auth reference table supports structural SQL parsing only.
// This is not Supabase Auth, storage, realtime or a full installation test.
import { PGlite } from "@electric-sql/pglite";
import { describe, it, expect } from "vitest";
import { packageMigrations } from "@/lib/system/migration.server";
import { installationPackage } from "@/lib/system/installation-package";
it("executes all 54 verified structural table definitions in isolated embedded PostgreSQL", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA extensions;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);",
    );
    const migrations = await packageMigrations();
    const first = migrations[0];
    if (!first) throw new Error("No structural migration");
    await db.exec(`BEGIN;${first.sql}COMMIT;`);
    const tables = (
      await db.query<{ name: string; rls: boolean; columns: number }>(
        "SELECT c.relname AS name,c.relrowsecurity AS rls,(SELECT count(*)::int FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r';",
      )
    ).rows;
    expect(tables.length).toBe(54);
    expect(tables.every((t) => t.rls)).toBe(true);
    expect(tables.reduce((total, t) => total + t.columns, 0)).toBe(369);
    expect(installationPackage.ready).toBe(false);
  } finally {
    await db.close();
  }
}, 15000);
