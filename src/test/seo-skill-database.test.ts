// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import originals from "@/lib/seo-studio/skills/builtin.json";
let db: PGlite;
const admin = "11111111-1111-4111-8111-111111111111",
  task = "22222222-2222-4222-8222-222222222222";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA auth TO authenticated;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '${admin}'::uuid$$;CREATE FUNCTION public.current_user_has_role(text) RETURNS boolean LANGUAGE sql AS $$SELECT coalesce(current_setting('test.admin',true),'')='yes'$$;CREATE FUNCTION public.seo_private_require_admin() RETURNS void LANGUAGE plpgsql AS $$BEGIN IF NOT public.current_user_has_role('admin') THEN RAISE EXCEPTION 'seo_admin_required';END IF;END$$;CREATE TABLE seo_studio_tasks(id uuid,agent integer);INSERT INTO seo_studio_tasks VALUES('${task}',2);CREATE TABLE seo_studio_runs(id uuid PRIMARY KEY,inputs jsonb);CREATE FUNCTION seo_studio_command(text,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$DECLARE r jsonb;BEGIN INSERT INTO seo_studio_runs VALUES(($2->>'run_id')::uuid,'{"task":{}}') RETURNING to_jsonb(seo_studio_runs.*) INTO r;RETURN r;END$$;`,
  );
  await db.exec(readFileSync("docs/seo-department/SKILL_LIBRARY_PREPARED.sql", "utf8"));
}, 120000);
afterAll(async () => db.close());
async function role(sql: string, args: unknown[] = [], isAdmin = true) {
  await db.query("select set_config('test.admin',$1,false)", [isAdmin ? "yes" : "no"]);
  await db.exec("SET ROLE authenticated");
  try {
    return await db.query(sql, args);
  } finally {
    await db.exec("RESET ROLE");
  }
}
it("imports seven skills and denies non-admin access", async () => {
  const r = await role("select seo_studio_skill_snapshot() s");
  expect((r.rows[0] as { s: { skills: unknown[] } }).s.skills).toHaveLength(7);
  await expect(role("select seo_studio_skill_snapshot()", [], false)).rejects.toThrow(
    "seo_admin_required",
  );
});
it("denies anonymous calls and browser writes", async () => {
  const r = await db.query<{ allowed: boolean }>(
    "select has_function_privilege('anon','seo_studio_skill_snapshot(integer)','EXECUTE') allowed",
  );
  expect(r.rows[0]?.allowed).toBe(false);
  const w = await db.query<{ allowed: boolean }>(
    "select has_table_privilege('authenticated','seo_studio_skill_versions','INSERT,UPDATE,DELETE') allowed",
  );
  expect(w.rows[0]?.allowed).toBe(false);
});
it("freezes exact instructions with the run atomically", async () => {
  const r = await role("select seo_studio_begin_skill_run($1) r", [
    JSON.stringify({ task_id: task, run_id: crypto.randomUUID(), version: 1 }),
  ]);
  expect((r.rows[0] as { r: { inputs: { skills: unknown[] } } }).r.inputs.skills).toHaveLength(7);
});
it("retains immutable history and rejects stale saves", async () => {
  const s = originals[0];
  if (!s) throw new Error();
  const input = { ...s, enabled: false, reason: "Disable for isolated acceptance" };
  await role("select seo_studio_skill_save($1)", [JSON.stringify(input)]);
  await expect(role("select seo_studio_skill_save($1)", [JSON.stringify(input)])).rejects.toThrow(
    "skill_version_conflict",
  );
  await expect(db.exec("UPDATE seo_studio_skill_versions SET enabled=true")).rejects.toThrow(
    "immutable",
  );
  expect(
    (await db.query("select * from seo_studio_skill_versions where slug='yaarzo-seo-aeo'")).rows,
  ).toHaveLength(2);
});
it("disabled assignment cannot start a run", async () => {
  const run = crypto.randomUUID();
  await expect(
    role("select seo_studio_begin_skill_run($1)", [
      JSON.stringify({ task_id: task, run_id: run, version: 1 }),
    ]),
  ).rejects.toThrow("assigned_skill_disabled");
  expect((await db.query("select * from seo_studio_runs where id=$1", [run])).rows).toHaveLength(0);
});
it("restores earlier content as a new revision without overwriting history", async () => {
  const s = originals[0];
  if (!s) throw new Error();
  await role("select seo_studio_skill_save($1)", [
    JSON.stringify({ ...s, version: 2, reason: "Restore v1" }),
  ]);
  const r = await db.query<{ version: number; enabled: boolean }>(
    "select version,enabled from seo_studio_skill_versions where slug=$1 order by version",
    [s.slug],
  );
  expect(r.rows).toEqual([
    { version: 1, enabled: true },
    { version: 2, enabled: false },
    { version: 3, enabled: true },
  ]);
});
it("validates duplicate headings at the database boundary", async () => {
  const s = originals[0];
  if (!s) throw new Error();
  await expect(
    role("select seo_studio_skill_save($1)", [
      JSON.stringify({ ...s, version: 3, sections: ["Repeated", "Repeated"], reason: "Invalid" }),
    ]),
  ).rejects.toThrow("skill_contract_duplicates");
});
it("paginates preserved history without losing current revisions", async () => {
  const r = await role("select seo_studio_skill_snapshot(1) s");
  expect((r.rows[0] as { s: { skills: unknown[]; history: unknown[] } }).s.skills).toHaveLength(7);
  expect((r.rows[0] as { s: { history: unknown[] } }).s.history).toHaveLength(0);
});
