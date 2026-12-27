// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
import originals from "@/lib/seo-studio/skills/builtin.json";
import { SKILL_SAFEGUARDS, SKILL_SAFEGUARDS_VERSION, skillSchema } from "@/lib/seo-studio/skills";
let db: PGlite;
let foundationBefore: unknown;
async function foundationSnapshot() {
  return {
    tables: (
      await db.query(
        "select relname,relacl::text,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relname in ('seo_studio_campaigns','seo_studio_tasks','seo_studio_runs','seo_studio_settings','seo_studio_records','seo_studio_decisions') order by relname",
      )
    ).rows,
    policies: (
      await db.query(
        "select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' and tablename in ('seo_studio_campaigns','seo_studio_tasks','seo_studio_runs','seo_studio_settings','seo_studio_records','seo_studio_decisions') order by tablename,policyname",
      )
    ).rows,
    functions: (
      await db.query(
        "select oid::regprocedure::text name,pg_get_functiondef(oid) definition,proacl::text acl from pg_proc where proname in ('seo_studio_command','seo_studio_finish_run','seo_private_require_admin') order by proname",
      )
    ).rows,
  };
}
const admin = "11111111-1111-4111-8111-111111111111",
  member = "22222222-2222-4222-8222-222222222222";
const installer = readFileSync("docs/seo-department/SKILL_LIBRARY_PREPARED.sql", "utf8");
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT current_setting('test.role',true)$$;
    CREATE TYPE public.app_role AS ENUM('admin','moderator','user');
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,username text,display_name text);
    CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
    REVOKE ALL ON public.user_roles FROM PUBLIC,anon,authenticated;
    CREATE SCHEMA chat_private; REVOKE ALL ON SCHEMA chat_private FROM PUBLIC,anon,authenticated;
    CREATE FUNCTION chat_private.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=$1 AND role=$2)$$;
    REVOKE ALL ON FUNCTION chat_private.has_role(uuid,public.app_role) FROM PUBLIC,anon,authenticated,service_role;
    CREATE FUNCTION public.current_user_has_role(_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$SELECT chat_private.has_role((select auth.uid()),_role)$$;
    REVOKE ALL ON FUNCTION public.current_user_has_role(public.app_role) FROM PUBLIC,anon,authenticated,service_role;
    GRANT EXECUTE ON FUNCTION public.current_user_has_role(public.app_role) TO authenticated,service_role;
    INSERT INTO public.user_roles VALUES('${admin}','admin'),('${member}','user');
    INSERT INTO public.profiles VALUES('${admin}','admin','Admin');`);
  const files = readdirSync("supabase/migrations").sort();
  for (const file of files) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    if (
      !sql.includes("-- yaarzo-seo-studio-chatgpt-handoff") &&
      (sql.includes("-- yaarzo-seo-cms") || sql.includes("-- yaarzo-seo-studio"))
    )
      await db.exec(sql);
  }
  await db.exec(readFileSync("docs/seo-department/DIRECTOR_CATALOGUE_TEST_FIXTURE.sql", "utf8"));
  for (const file of files) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    if (sql.includes("-- yaarzo-seo-studio-chatgpt-handoff")) await db.exec(sql);
  }
  // Exact live grant boundary, not a public permissive stub.
  await db.exec(
    `REVOKE ALL ON FUNCTION public.seo_private_require_admin() FROM PUBLIC,anon,authenticated,service_role;`,
  );
  foundationBefore = await foundationSnapshot();
  await db.exec(installer);
}, 120000);
afterAll(async () => {
  await db.close();
});
async function as(sql: string, args: unknown[] = [], uid = admin, role = "authenticated") {
  await db.query("select set_config('test.uid',$1,false),set_config('test.role',$2,false)", [
    uid,
    role,
  ]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query<{ value: Record<string, unknown> }>(sql, args);
  } finally {
    await db.exec("RESET ROLE");
  }
}
async function command(action: string, data: Record<string, unknown>) {
  return (
    (
      await as("select public.seo_studio_command($1,$2::jsonb) value", [
        action,
        JSON.stringify(data),
      ])
    ).rows[0]?.value ?? {}
  );
}
async function task(agent = 2, dependencies: string[] = [], campaignId?: string) {
  const campaign = await command("campaign", {
    name: "Isolated skill permissions",
    objective: "Test saved integration",
    country: "IN",
    language: "English",
    priority: "P2",
  });
  return command("task", {
    campaign_id: campaignId ?? campaign["id"],
    objective: `Isolated assignment ${crypto.randomUUID()}`,
    agent,
    priority: "P2",
    evidence: "No production evidence",
    expected_deliverable: "Reviewed notes",
    acceptance_criteria: "Independent review",
    dependencies,
  });
}
async function start(t: Record<string, unknown>, version = t["version"]) {
  const run = crypto.randomUUID();
  return as("select public.seo_studio_begin_skill_run($1::jsonb) value", [
    JSON.stringify({ task_id: t["id"], version, run_id: run }),
  ]);
}
async function revision(overrides: Record<string, unknown> = {}) {
  const r = await db.query<{ version: number }>(
    "select max(version) version from public.seo_studio_skill_versions where slug='yaarzo-seo-aeo'",
  );
  return {
    ...originals[0],
    version: r.rows[0]?.version,
    reason: "Isolated version change",
    ...overrides,
  };
}
it("matches the live restricted helper permission and public role check", async () => {
  const r = await db.query<{ helper: boolean; rolecheck: boolean }>(
    "select has_function_privilege('authenticated','public.seo_private_require_admin()','EXECUTE') helper,has_function_privilege('authenticated','public.current_user_has_role(public.app_role)','EXECUTE') rolecheck",
  );
  expect(r.rows[0]).toEqual({ helper: false, rolecheck: true });
  await expect(as("select seo_private_require_admin() value")).rejects.toThrow("permission denied");
});
it("first installation leaves existing Studio grants, RLS and lifecycle functions unchanged", async () => {
  expect(await foundationSnapshot()).toEqual(foundationBefore);
});
it("administrator can read all preserved originals despite restricted helper", async () => {
  const r = await as("select seo_studio_skill_snapshot() value");
  expect(r.rows[0]?.value["skills"]).toHaveLength(7);
  const saved = await db.query<{ instructions: string; original_sha256: string }>(
    "select instructions,original_sha256 from seo_studio_skill_versions where version=1 order by slug",
  );
  expect(saved.rows).toEqual(
    [...originals]
      .sort((a, b) => a.slug.localeCompare(b.slug))
      .map(({ instructions, original_sha256 }) => ({ instructions, original_sha256 })),
  );
});
it.each([
  "seo_studio_skill_snapshot()",
  "seo_studio_skill_save('{}'::jsonb)",
  "seo_studio_begin_skill_run('{}'::jsonb)",
])("non-admin cannot invoke %s", async (call) => {
  await expect(as(`select ${call} value`, [], member)).rejects.toThrow("seo_admin_required");
});
it.each([
  "seo_studio_skill_snapshot()",
  "seo_studio_skill_save('{}'::jsonb)",
  "seo_studio_begin_skill_run('{}'::jsonb)",
])("anonymous cannot invoke %s", async (call) => {
  await expect(as(`select ${call} value`, [], "", "anon")).rejects.toThrow("permission denied");
});
it("RLS hides skill data from non-admins and anonymous table reads are denied", async () => {
  expect(
    (await as("select count(*) value from seo_studio_skill_versions", [], member)).rows[0]?.value,
  ).toBe(0);
  await expect(as("select * from seo_studio_skill_versions", [], "", "anon")).rejects.toThrow(
    "permission denied",
  );
});
it("browser roles cannot use private helpers, schema or direct table writes", async () => {
  const r = await db.query<{ usage: boolean; execute: boolean; write: boolean }>(
    "select has_schema_privilege('authenticated','seo_skill_private','USAGE') usage,has_function_privilege('authenticated','seo_skill_private.save(jsonb)','EXECUTE') execute,has_table_privilege('authenticated','seo_studio_skill_versions','INSERT,UPDATE,DELETE') write",
  );
  expect(r.rows[0]).toEqual({ usage: false, execute: false, write: false });
  await expect(as("select seo_skill_private.snapshot(0) value")).rejects.toThrow(
    "permission denied",
  );
  await expect(
    as("update seo_studio_skill_versions set enabled=false returning slug value"),
  ).rejects.toThrow("permission denied");
});
it("admin saves new revisions and cannot replace original source checksum", async () => {
  const input = await revision({ original_sha256: "0".repeat(64) });
  const r = await as("select seo_studio_skill_save($1::jsonb) value", [JSON.stringify(input)]);
  expect(r.rows[0]?.value["version"]).toBe(Number(input.version) + 1);
  const saved = await db.query<{ original_sha256: string }>(
    "select original_sha256 from seo_studio_skill_versions where slug='yaarzo-seo-aeo' order by version desc limit 1",
  );
  expect(saved.rows[0]?.original_sha256).toBe(originals[0]?.original_sha256);
  await expect(
    as("select seo_studio_skill_save($1::jsonb) value", [JSON.stringify(input)]),
  ).rejects.toThrow("skill_version_conflict");
});
const invalidContracts: [string, unknown][] = [
  ["numeric element", [123]],
  ["object element", [{ a: 1 }]],
  ["boolean element", [true]],
  ["null element", [null]],
  ["array element", [["Nested"]]],
  ["mixed elements", ["Valid", 123]],
  ["empty array", []],
  ["empty string", [""]],
  ["blank string", [" \t\n\u00a0\ufeff"]],
  ["duplicate strings", ["Same", "Same"]],
  ["trimmed duplicates", ["Same", "\tSame\n"]],
  ["missing array", undefined],
  ["null array", null],
  ["object instead of array", { a: "Heading" }],
  ["string instead of array", "Heading"],
];
for (const field of ["sections", "criteria"] as const) {
  const maxItems = field === "sections" ? 20 : 10;
  const maxLength = field === "sections" ? 160 : 240;
  it.each([
    ...invalidContracts,
    ["too many items", Array.from({ length: maxItems + 1 }, (_, i) => `Item ${i}`)],
    ["oversized string", ["x".repeat(maxLength + 1)]],
    ["oversized Unicode string", ["😀".repeat(maxLength) + "x"]],
  ] as [string, unknown][])(`rejects ${field}: %s without appending history`, async (_, value) => {
    const input = await revision({ [field]: value });
    expect(skillSchema.safeParse(input).success).toBe(false);
    const before = await db.query("select count(*) total from seo_studio_skill_versions");
    const error = Array.isArray(value) && value.every((x) => typeof x === "string") &&
      new Set(value.map((x) => x.trim())).size !== value.length
      ? "skill_contract_duplicates" : "skill_contract_invalid";
    await expect(as("select seo_studio_skill_save($1::jsonb) value", [JSON.stringify(input)]))
      .rejects.toThrow(error);
    expect((await db.query("select count(*) total from seo_studio_skill_versions")).rows)
      .toEqual(before.rows);
  });
  it.each([
    ["valid strings", ["Heading", "Evidence"]],
    ["trimmed strings", ["\t Heading\n", "\u00a0Evidence\ufeff"]],
    ["maximum item count", Array.from({ length: maxItems }, (_, i) => `Item ${i}`)],
    ["maximum length", ["x".repeat(maxLength)]],
    ["maximum Unicode length", ["😀".repeat(maxLength)]],
  ] as [string, string[]][])(`accepts ${field}: %s with schema-normalized values`, async (_, value) => {
    const input = await revision({ [field]: value });
    const expected = skillSchema.parse(input);
    const result = await as("select seo_studio_skill_save($1::jsonb) value", [JSON.stringify(input)]);
    expect(result.rows[0]?.value["version"]).toBe(Number(input.version) + 1);
    const saved = await db.query<{ contract: unknown; original_sha256: string }>(
      `select ${field} contract,original_sha256 from seo_studio_skill_versions where slug=$1 and version=$2`,
      [input.slug, Number(input.version) + 1],
    );
    expect(saved.rows[0]?.contract).toEqual(expected[field]);
    expect(saved.rows[0]?.original_sha256).toBe(originals[0]?.original_sha256);
  });
}
it("immutable revisions reject even owner updates and deletes", async () => {
  await expect(db.exec("update seo_studio_skill_versions set enabled=false")).rejects.toThrow(
    "skill_history_immutable",
  );
  await expect(db.exec("delete from seo_studio_skill_versions")).rejects.toThrow(
    "skill_history_immutable",
  );
});
it("repeat installation preserves current versions and all existing grants/lifecycle definitions", async () => {
  const before = await db.query(
    "select slug,version,instructions,original_sha256 from seo_studio_skill_versions order by slug,version",
  );
  const foundation = await db.query(
    "select oid::regprocedure::text name,pg_get_functiondef(oid) definition,proacl::text acl from pg_proc where proname in ('seo_studio_command','seo_studio_finish_run','seo_private_require_admin') order by proname",
  );
  await db.exec(installer);
  expect(
    (
      await db.query(
        "select slug,version,instructions,original_sha256 from seo_studio_skill_versions order by slug,version",
      )
    ).rows,
  ).toEqual(before.rows);
  expect(
    (
      await db.query(
        "select oid::regprocedure::text name,pg_get_functiondef(oid) definition,proacl::text acl from pg_proc where proname in ('seo_studio_command','seo_studio_finish_run','seo_private_require_admin') order by proname",
      )
    ).rows,
  ).toEqual(foundation.rows);
});
it("execution gate denies runs atomically", async () => {
  await db.exec("update seo_studio_settings set execution_enabled=false");
  const t = await task();
  await expect(start(t)).rejects.toThrow("studio_execution_disabled");
  expect(
    (await db.query("select * from seo_studio_runs where task_id=$1", [t["id"]])).rows,
  ).toHaveLength(0);
});
it("freezes exact skill revisions and safeguards without starting AI", async () => {
  await db.exec("update seo_studio_settings set execution_enabled=true");
  const t = await task();
  const r = await start(t);
  const inputs = r.rows[0]?.value["inputs"] as {
    skills: typeof originals;
    safeguards: { version: string; instructions: string; cms_handoff: string };
  };
  expect(inputs.skills).toHaveLength(7);
  expect(inputs.safeguards).toMatchObject({
    version: SKILL_SAFEGUARDS_VERSION,
    instructions: SKILL_SAFEGUARDS,
    cms_handoff: "draft-only",
  });
  const before = inputs.skills.find((s) => s.slug === "yaarzo-seo-aeo")?.version;
  await as("select seo_studio_skill_save($1::jsonb) value", [JSON.stringify(await revision())]);
  const saved = await db.query<{ inputs: typeof inputs }>(
    "select inputs from seo_studio_runs where id=$1",
    [r.rows[0]?.value["id"]],
  );
  expect(saved.rows[0]?.inputs.skills.find((s) => s.slug === "yaarzo-seo-aeo")?.version).toBe(
    before,
  );
});
it("existing stale-version, dependency and CMS approval gates remain enforced", async () => {
  const t = await task();
  await expect(start(t, 999)).rejects.toThrow("studio_stale_version");
  const dependent = await task(2, [String(t["id"])], String(t["campaign_id"]));
  await expect(start(dependent)).rejects.toThrow("studio_dependency_incomplete");
  const writer = await task(7);
  await expect(
    command("handoff", {
      task_id: writer["id"],
      version: writer["version"],
      title: "Isolated draft",
      slug: "isolated-draft",
      content_type: "blog_post",
      language_code: "en",
    }),
  ).rejects.toThrow("studio_approved_writer_required");
});
it("disabled assigned skills block runs without creating records", async () => {
  await as("select seo_studio_skill_save($1::jsonb) value", [
    JSON.stringify(await revision({ enabled: false })),
  ]);
  const t = await task();
  await expect(start(t)).rejects.toThrow("assigned_skill_disabled");
  expect(
    (await db.query("select * from seo_studio_runs where task_id=$1", [t["id"]])).rows,
  ).toHaveLength(0);
  await as("select seo_studio_skill_save($1::jsonb) value", [
    JSON.stringify(await revision({ enabled: true })),
  ]);
});
it("rollback requires exported history and resolved runs, preserves records, and can be reinstalled", async () => {
  const rollback = readFileSync("docs/seo-department/SKILL_LIBRARY_ROLLBACK_PREPARED.sql", "utf8");
  await expect(db.exec(rollback)).rejects.toThrow("skill_rollback_export_confirmation_required");
  await db.exec("ROLLBACK");
  await db.exec("SET seo_skill.rollback_confirmed = 'history-exported'");
  await expect(db.exec(rollback)).rejects.toThrow("skill_rollback_active_runs");
  await db.exec("ROLLBACK");
  const runs = await db.query<{ id: string }>(
    "select id from seo_studio_runs where status='running'",
  );
  for (const run of runs.rows) {
    await as(
      "select seo_studio_finish_run($1,'{}'::jsonb,'failed','Isolated rollback acceptance') value",
      [run.id],
      admin,
      "service_role",
    );
  }
  const before = await db.query(
    "select slug,version,instructions from seo_studio_skill_versions order by slug,version",
  );
  const history = await db.query("select id,inputs,output from seo_studio_runs order by id");
  await db.exec(rollback);
  expect(
    (await db.query("select to_regprocedure('public.seo_studio_skill_save(jsonb)') removed")).rows,
  ).toEqual([{ removed: null }]);
  expect(
    (
      await db.query(
        "select slug,version,instructions from seo_studio_skill_versions order by slug,version",
      )
    ).rows,
  ).toEqual(before.rows);
  expect((await db.query("select id,inputs,output from seo_studio_runs order by id")).rows).toEqual(
    history.rows,
  );
  await db.exec(installer);
  expect(
    (await as("select seo_studio_skill_snapshot() value")).rows[0]?.value["skills"],
  ).toHaveLength(7);
});
