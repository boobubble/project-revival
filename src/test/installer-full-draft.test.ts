// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import { installationPackage } from "@/lib/system/installation-package";
let db: PGlite;
const sql = (file: string) =>
  readFileSync(`src/lib/system/installation-package/${file}.sql`, "utf8");
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE SCHEMA extensions;CREATE SCHEMA storage;CREATE SCHEMA realtime;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
 CREATE TABLE storage.objects(id uuid,metadata jsonb,bucket_id text,name text);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$SELECT current_setting('test.role',true)$$;
 CREATE FUNCTION realtime.send(jsonb,text,text,boolean) RETURNS void LANGUAGE sql AS $$SELECT$$;`);
  await db.exec(`BEGIN;${sql("0001_tables")} COMMIT;`);
}, 30000);
afterAll(() => db.close());
it("constructs all 54 draft application tables in an isolated database, not a hosted Supabase installation", async () => {
  const tables = (
    await db.query<{ n: number }>(
      "SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'",
    )
  ).rows[0]?.n;
  expect(tables).toBe(installationPackage.counts.tables);
});
it("browser roles cannot truncate or alter any draft application table", async () => {
  for (const role of ["anon", "authenticated"]) {
    const dangerous = (
      await db.query(
        "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND (has_table_privilege($1,c.oid,'TRUNCATE') OR has_table_privilege($1,c.oid,'TRIGGER') OR has_table_privilege($1,c.oid,'REFERENCES') OR has_table_privilege($1,c.oid,'MAINTAIN'))",
        [role],
      )
    ).rows;
    expect(dangerous).toEqual([]);
  }
});
it("all reconstructed tables retain row-level security", async () => {
  expect(
    (
      await db.query(
        "SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity",
      )
    ).rows,
  ).toEqual([]);
});
it("retains a hard execution gate for unresolved safe social definitions and hosted prerequisites", () => {
  expect(installationPackage.ready).toBe(false);
  expect(installationPackage.unresolved.some((x) => x.startsWith("public.social_execute"))).toBe(
    true,
  );
  expect(installationPackage.unresolved.some((x) => x.startsWith("public.social_flag"))).toBe(true);
});
