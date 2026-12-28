// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
const ADMIN = "11111111-1111-4111-8111-111111111111",
  MEMBER = "22222222-2222-4222-8222-222222222222";
let db: PGlite;
let sequence = 0;
async function as(role: string, uid: string, sql: string, args: unknown[] = []) {
  await db.query("select set_config('test.uid',$1,false),set_config('test.role',$2,false)", [
    uid,
    role,
  ]);
  if (role !== "postgres") await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query<{ value: Record<string, unknown> }>(sql, args);
  } finally {
    await db.exec("RESET ROLE");
  }
}
async function command(action: string, data: Record<string, unknown>, uid = ADMIN) {
  const r = await as(
    uid ? "authenticated" : "anon",
    uid,
    "select seo_studio_command($1,$2::jsonb) value",
    [action, JSON.stringify(data)],
  );
  return r.rows[0]?.value ?? {};
}
async function campaign() {
  return String(
    (
      await command("campaign", {
        name: `Campaign ${++sequence}`,
        objective: "Complete department setup",
        country: "IN",
        language: "English",
        priority: "P2",
      })
    )["id"],
  );
}
async function task(c: string, extra: Record<string, unknown> = {}) {
  return await command("task", {
    campaign_id: c,
    objective: `Task ${++sequence}`,
    agent: 2,
    priority: "P2",
    evidence: "Source unavailable",
    expected_deliverable: "Complete usable notes",
    acceptance_criteria: "Independent accuracy check",
    dependencies: [],
    ...extra,
  });
}
const id = (t: Record<string, unknown>) => String(t["id"]);
const ref = (t: Record<string, unknown>) => ({ task_id: id(t), version: Number(t["version"]) });
async function ready(c: string, extra: Record<string, unknown> = {}) {
  let t = await task(c, extra);
  t = await command("deliverable", { ...ref(t), deliverable: "Complete department notes" });
  return t;
}
async function approve(t: Record<string, unknown>) {
  const current = await db.query<{ status: string }>(
    "select status from seo_studio_tasks where id=$1",
    [id(t)],
  );
  if (current.rows[0]?.status !== "Under Review")
    await command("status", {
      ...ref(t),
      status: "Under Review",
      reason: "Director began exact-version review",
    });
  await command("decision", {
    ...ref(t),
    reviewer_agent: 1,
    decision: "Approved",
    reason: "Reviewed exact version",
    evidence_checks: [
      {
        classification: "Unverified assumption",
        claim: "Sources unavailable; no measured claims accepted",
        source: "unavailable",
        collectedAt: "",
      },
    ],
    verification: "",
  });
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
 CREATE SCHEMA auth;GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('test.role',true) $$;
 CREATE TYPE public.app_role AS ENUM('admin','moderator','user');
 CREATE TABLE public.profiles(id uuid PRIMARY KEY,username text,display_name text);
 CREATE TABLE public.test_roles(user_id uuid,role public.app_role);
 CREATE FUNCTION public.current_user_has_role(_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM public.test_roles WHERE user_id=auth.uid() AND role=_role) $$;
 INSERT INTO public.test_roles VALUES('${ADMIN}','admin'),('${MEMBER}','user');
 INSERT INTO public.profiles VALUES('${ADMIN}','admin','Admin');`);
  for (const file of readdirSync("supabase/migrations").sort()) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    if (
      !sql.includes("-- yaarzo-seo-studio-chatgpt-handoff") &&
      (sql.includes("-- yaarzo-seo-cms") || sql.includes("-- yaarzo-seo-studio"))
    )
      await db.exec(sql);
  }
  await db.exec(readFileSync("docs/seo-department/DIRECTOR_CATALOGUE_TEST_FIXTURE.sql", "utf8"));
  for (const file of readdirSync("supabase/migrations").sort()) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    if (sql.includes("-- yaarzo-seo-studio-chatgpt-handoff")) await db.exec(sql);
  }
  if (process.env["DIRECTOR_SQL"]) await db.exec(readFileSync(process.env["DIRECTOR_SQL"], "utf8"));
}, 120000);
afterAll(async () => {
  await db.close();
});
describe("SEO Studio durable governance", () => {
  it.each(["Review", "Submitted for Review"])(
    "preserves dependency, exact-version approval and draft-only handoff for %s",
    async (status) => {
      const c = await campaign();
      const writer = await ready(c, { agent: 7 });
      // Isolated fixture only: emulate the live legacy finish status without altering its function.
      await db.query("update seo_studio_tasks set status=$1 where id=$2", [status, id(writer)]);
      const dependent = await task(c, { agent: 6, dependencies: [id(writer)] });
      await command("settings", {
        execution_enabled: true,
        owner_instruction: "Isolated review compatibility test",
      });
      await expect(
        command("begin_run", { ...ref(dependent), run_id: crypto.randomUUID() }),
      ).rejects.toThrow("studio_dependency_incomplete");
      await expect(
        command("decision", {
          ...ref(writer),
          reviewer_agent: 1,
          decision: "Approved",
          reason: "Cannot skip review",
          evidence_checks: [],
        }),
      ).rejects.toThrow("studio_review_required");
      const handoff = {
        ...ref(writer),
        title: "Reviewed draft",
        slug: `compatibility-${++sequence}`,
        language_code: "en",
        content_type: "blog_post",
      };
      await expect(command("handoff", handoff)).rejects.toThrow("studio_approved_writer_required");
      await command("decision", {
        ...ref(writer),
        reviewer_agent: 6,
        decision: "Reviewed",
        reason: "Independent exact-version review",
      });
      await approve(writer);
      await expect(command("handoff", handoff)).rejects.toThrow(
        "studio_writer_verification_required",
      );
      await command("decision", {
        ...ref(writer),
        reviewer_agent: 1,
        decision: "Verified",
        reason: "Verify draft",
        verification: "Acceptance criteria checked",
      });
      await command("decision", {
        ...ref(writer),
        reviewer_agent: 1,
        decision: "Completed",
        reason: "Reviewed and verified",
      });
      const result = await command("handoff", handoff);
      const content = await db.query<{ status: string }>(
        "select status from seo_contents where id=$1",
        [result["contentId"]],
      );
      expect(content.rows[0]?.status).toBe("draft");
      const approvals = await db.query<{ count: number }>(
        "select count(*)::int count from seo_content_approvals where content_id=$1",
        [result["contentId"]],
      );
      expect(approvals.rows[0]?.count).toBe(0);
      await expect(
        command("handoff", { ...handoff, version: Number(writer["version"]) - 1 }),
      ).rejects.toThrow("studio_stale_version");
      const run = await command("begin_run", { ...ref(dependent), run_id: crypto.randomUUID() });
      expect(run["status"]).toBe("running");
      await command("settings", {
        execution_enabled: false,
        owner_instruction: "Restore isolated fixture default",
      });
    },
  );
  it("denies anonymous and non-admin commands", async () => {
    await expect(command("campaign", {}, "")).rejects.toThrow();
    await expect(command("campaign", {}, MEMBER)).rejects.toThrow("seo_admin_required");
  });
  it("denies anonymous and non-admin snapshots", async () => {
    await expect(as("anon", "", "select seo_studio_snapshot(null,0) value")).rejects.toThrow();
    await expect(
      as("authenticated", MEMBER, "select seo_studio_snapshot(null,0) value"),
    ).rejects.toThrow("seo_admin_required");
  });
  it("revokes all direct browser writes despite permissive defaults", async () => {
    for (const name of ["campaigns", "tasks", "runs", "records", "decisions", "settings"]) {
      const r = await db.query<{ allowed: boolean }>(
        "select has_table_privilege('authenticated',$1,'INSERT,UPDATE,DELETE,TRUNCATE') allowed",
        [`public.seo_studio_${name}`],
      );
      expect(r.rows[0]?.allowed).toBe(false);
    }
  });
  it("starts execution disabled", async () => {
    const c = await campaign(),
      t = await task(c);
    await expect(command("begin_run", { ...ref(t), run_id: crypto.randomUUID() })).rejects.toThrow(
      "studio_execution_disabled",
    );
  });
  it("requires owner instructions for enabling", async () => {
    await expect(
      command("settings", { execution_enabled: true, owner_instruction: "" }),
    ).rejects.toThrow("studio_owner_instruction_required");
  });
  it("rejects invalid markets and priorities", async () => {
    await expect(
      command("campaign", {
        name: "X",
        objective: "X",
        country: "XX",
        language: "English",
        priority: "P2",
      }),
    ).rejects.toThrow();
  });
  it("rejects duplicate assignments", async () => {
    const c = await campaign();
    await task(c, { objective: "Unique assignment" });
    await expect(task(c, { objective: "Unique assignment" })).rejects.toThrow(
      "studio_duplicate_assignment",
    );
  });
  it("rejects cross-campaign dependencies", async () => {
    const a = await campaign(),
      b = await campaign(),
      t = await task(a);
    await expect(task(b, { dependencies: [id(t)] })).rejects.toThrow("studio_dependency_invalid");
  });
  it("refuses completion without deliverable and exact-version approval", async () => {
    const t = await task(await campaign());
    await expect(
      command("decision", {
        ...ref(t),
        reviewer_agent: 1,
        decision: "Completed",
        reason: "done",
        verification: "checked",
      }),
    ).rejects.toThrow("studio_deliverable_required");
  });
  it("requires Director authority to approve", async () => {
    const t = await ready(await campaign());
    await expect(
      command("decision", {
        ...ref(t),
        reviewer_agent: 3,
        decision: "Approved",
        reason: "checked",
      }),
    ).rejects.toThrow("studio_director_required");
  });
  it("requires independent review for high-priority work", async () => {
    const t = await ready(await campaign(), { priority: "P1" });
    await expect(approve(t)).rejects.toThrow("studio_independent_review_required");
    await command("decision", {
      ...ref(t),
      reviewer_agent: 4,
      decision: "Reviewed",
      reason: "Ownership checked",
    });
    await approve(t);
  });
  it("refuses self-review", async () => {
    const t = await ready(await campaign());
    await expect(
      command("decision", { ...ref(t), reviewer_agent: 2, decision: "Reviewed", reason: "self" }),
    ).rejects.toThrow("studio_independent_review_required");
  });
  it("requires completed dependencies for approval", async () => {
    const c = await campaign(),
      dep = await task(c),
      t = await ready(c, { dependencies: [id(dep)] });
    await expect(approve(t)).rejects.toThrow("studio_dependency_incomplete");
  });
  it("requires verification before completing approved work", async () => {
    const t = await ready(await campaign());
    await approve(t);
    await expect(
      command("decision", {
        ...ref(t),
        reviewer_agent: 1,
        decision: "Completed",
        reason: "done",
        verification: "",
      }),
    ).rejects.toThrow("studio_verification_required");
    await command("decision", {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Verified",
      reason: "Acceptance checked",
      verification: "Compared every acceptance criterion to deliverable",
    });
    await command("decision", {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Completed",
      reason: "Verified work complete",
      verification: "",
    });
  });
  it("invalidates prior approval when deliverable changes", async () => {
    let t = await ready(await campaign());
    await approve(t);
    const old = { ...ref(t) };
    t = await command("deliverable", { ...old, deliverable: "Changed notes" });
    await expect(
      command("decision", {
        ...old,
        reviewer_agent: 1,
        decision: "Completed",
        reason: "old",
        verification: "old",
      }),
    ).rejects.toThrow("studio_stale_version");
    await expect(
      command("decision", {
        ...ref(t),
        reviewer_agent: 1,
        decision: "Completed",
        reason: "old",
        verification: "old",
      }),
    ).rejects.toThrow("studio_approval_required");
  });
  it("retains immutable research revisions across campaigns", async () => {
    const a = await campaign(),
      b = await campaign(),
      key = `shared-${++sequence}`;
    const r1 = await command("record", {
      campaign_id: a,
      kind: "keyword",
      registry_key: key,
      body: { intent: "friend making", metric: "unavailable" },
      reason: "First research",
    });
    const r2 = await command("record", {
      campaign_id: b,
      kind: "keyword",
      registry_key: key,
      body: { intent: "friend making", metric: "unavailable" },
      reason: "Market review",
    });
    expect(r1["version"]).toBe(1);
    expect(r2["version"]).toBe(2);
    await expect(
      as("service_role", "", "update seo_studio_records set reason='overwrite' where id=$1", [
        r1["id"],
      ]),
    ).rejects.toThrow("seo_immutable_record");
  });
  it("persists run inputs, deduplicates execution, and saves output for review only", async () => {
    await command("settings", {
      execution_enabled: true,
      owner_instruction: "Testing isolated department",
    });
    const c = await campaign(),
      t = await task(c),
      rid = crypto.randomUUID();
    const r = await command("begin_run", { ...ref(t), run_id: rid });
    expect(r["status"]).toBe("running");
    await expect(command("begin_run", { ...ref(t), run_id: rid })).rejects.toThrow(
      "studio_run_already_started",
    );
    await expect(command("deliverable", { ...ref(t), deliverable: "Overwrite" })).rejects.toThrow(
      "studio_run_active",
    );
    await as(
      "service_role",
      "",
      "select seo_studio_finish_run($1,$2::jsonb,'succeeded','') value",
      [rid, JSON.stringify({ deliverable: "Usable output" })],
    );
    const state = await db.query<{ status: string; version: number }>(
      "select status,version from seo_studio_tasks where id=$1",
      [id(t)],
    );
    expect(state.rows[0]).toEqual({ status: "Submitted for Review", version: 2 });
  });
  it("denies browser run completion and private commands", async () => {
    await expect(
      as("authenticated", ADMIN, "select seo_studio_finish_run($1,null,'failed','x') value", [
        crypto.randomUUID(),
      ]),
    ).rejects.toThrow();
    await expect(
      as("authenticated", ADMIN, "select seo_studio_private_command('campaign','{}') value"),
    ).rejects.toThrow();
  });
  it("keeps unknown runs locked against automatic replay", async () => {
    const c = await campaign(),
      t = await task(c),
      rid = crypto.randomUUID();
    await command("begin_run", { ...ref(t), run_id: rid });
    await as(
      "service_role",
      "",
      "select seo_studio_finish_run($1,null,'unknown','Inspect logs') value",
      [rid],
    );
    await expect(
      command("begin_run", { ...ref(t), run_id: crypto.randomUUID() }),
    ).rejects.toThrow();
  });
  it("does not complete a campaign with incomplete tasks", async () => {
    const c = await campaign();
    await task(c);
    await expect(
      command("campaign_status", { campaign_id: c, status: "Completed", reason: "done" }),
    ).rejects.toThrow("studio_campaign_tasks_incomplete");
  });
  it("hands approved writer output to the existing CMS as one draft, never published", async () => {
    const c = await campaign();
    const t = await ready(c, { agent: 7 });
    await expect(
      command("handoff", {
        ...ref(t),
        title: "Draft",
        slug: `studio-draft-${++sequence}`,
        language_code: "en",
        content_type: "blog_post",
      }),
    ).rejects.toThrow("studio_approved_writer_required");
    await command("decision", {
      ...ref(t),
      reviewer_agent: 6,
      decision: "Reviewed",
      reason: "Audit exact writer version",
    });
    await approve(t);
    await expect(
      command("handoff", {
        ...ref(t),
        title: "Draft",
        slug: `blocked-${++sequence}`,
        language_code: "en",
        content_type: "blog_post",
      }),
    ).rejects.toThrow("studio_writer_verification_required");
    await command("decision", {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Verified",
      reason: "Final verification",
      verification: "Every writer acceptance criterion checked",
    });
    await command("decision", {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Completed",
      reason: "Verified output complete",
    });
    const input = {
      ...ref(t),
      title: "Draft",
      slug: `studio-draft-${++sequence}`,
      language_code: "en",
      content_type: "blog_post",
    };
    const r = await command("handoff", input);
    const again = await command("handoff", input);
    expect(again["contentId"]).toBe(r["contentId"]);
    const content = await db.query<{ status: string }>(
      "select status from seo_contents where id=$1",
      [r["contentId"]],
    );
    expect(content.rows[0]?.status).toBe("draft");
    const approvals = await db.query<{ count: number }>(
      "select count(*)::int count from seo_content_approvals where content_id=$1",
      [r["contentId"]],
    );
    expect(approvals.rows[0]?.count).toBe(0);
  });
  it("refuses CMS handoff without Agent 06 exact-version audit", async () => {
    const t = await ready(await campaign(), { agent: 7 });
    await approve(t);
    await expect(
      command("handoff", {
        ...ref(t),
        title: "Draft",
        slug: `no-audit-${++sequence}`,
        language_code: "en",
        content_type: "blog_post",
      }),
    ).rejects.toThrow("studio_writer_audit_required");
  });
  it("assigns the seven-agent dependency pipeline atomically without runs", async () => {
    const c = await campaign();
    const r = await command("pipeline", { campaign_id: c });
    expect(r["taskIds"]).toHaveLength(7);
    const tasks = await db.query<{ agent: number; dependencies: string[] }>(
      "select agent,dependencies from seo_studio_tasks where campaign_id=$1 order by created_at,id",
      [c],
    );
    expect(tasks.rows.map((t) => t.agent).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(tasks.rows.find((t) => t.agent === 1)?.dependencies).toHaveLength(6);
    await expect(command("pipeline", { campaign_id: c })).rejects.toThrow(
      "studio_duplicate_assignment",
    );
    const runs = await db.query<{ count: number }>(
      "select count(*)::int count from seo_studio_runs r join seo_studio_tasks t on t.id=r.task_id where t.campaign_id=$1",
      [c],
    );
    expect(runs.rows[0]?.count).toBe(0);
  });
  it("bounds snapshot pages", async () => {
    await expect(
      as("authenticated", ADMIN, "select seo_studio_snapshot(null,-1) value"),
    ).rejects.toThrow("studio_page_invalid");
  });
  it("audits delegation, timestamps and immutable revision snapshots", async () => {
    let t = await task(await campaign(), { agent: 1 });
    await command("status", {
      ...ref(t),
      status: "In Progress",
      reason: "Director coordination started",
    });
    t = await command("deliverable", { ...ref(t), deliverable: "Director initial Site Kit" });
    await command("decision", {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Rejected",
      reason: "Missing specialist evidence",
      verification: "",
    });
    const firstVersion = Number(t["version"]);
    t = await command("deliverable", {
      ...ref(t),
      deliverable: "Director revised Site Kit with limitations",
    });
    expect(t["version"]).toBe(firstVersion + 1);
    const history = await db.query<{
      body: { task: { deliverable: string }; actor: string; timestamp: string };
    }>("select body from seo_studio_records where registry_key=$1 order by version", [
      `task-history:${id(t)}`,
    ]);
    expect(history.rows.some((r) => r.body.task.deliverable === "Director initial Site Kit")).toBe(
      true,
    );
    expect(history.rows.every((r) => r.body.actor === ADMIN && !!r.body.timestamp)).toBe(true);
    const decisions = await db.query<{ created_by: string; task_version: number; reason: string }>(
      "select created_by,task_version,reason from seo_studio_decisions where task_id=$1",
      [id(t)],
    );
    expect(decisions.rows[0]).toEqual({
      created_by: ADMIN,
      task_version: firstVersion,
      reason: "Missing specialist evidence",
    });
  });
  it("rejects invalid transitions, empty reasons and missing dependencies", async () => {
    const c = await campaign(),
      dep = await task(c),
      t = await task(c, { dependencies: [id(dep)] });
    await expect(
      command("status", { ...ref(t), status: "Completed", reason: "Skip" }),
    ).rejects.toThrow("studio_transition_invalid");
    await expect(command("status", { ...ref(t), status: "Blocked", reason: "" })).rejects.toThrow(
      "studio_reason_required",
    );
    await expect(
      command("status", { ...ref(t), status: "In Progress", reason: "Start" }),
    ).rejects.toThrow("studio_dependency_incomplete");
    await command("status", { ...ref(t), status: "Blocked", reason: "Waiting on research" });
    await command("status", { ...ref(t), status: "Cancelled", reason: "Owner removed scope" });
    await expect(
      command("deliverable", { ...ref(t), deliverable: "Bypass cancellation" }),
    ).rejects.toThrow("studio_transition_invalid");
  });
  it("requires reviewed evidence and valid sources for factual approvals", async () => {
    const t = await ready(await campaign());
    await command("status", { ...ref(t), status: "Under Review", reason: "Review started" });
    const decision = {
      ...ref(t),
      reviewer_agent: 1,
      decision: "Approved",
      reason: "Check sources",
      verification: "",
    };
    await expect(command("decision", decision)).rejects.toThrow("studio_evidence_review_required");
    await expect(
      command("decision", {
        ...decision,
        evidence_checks: [
          {
            classification: "Verified fact",
            claim: "Traffic increased",
            source: "unavailable",
            collectedAt: "",
          },
        ],
      }),
    ).rejects.toThrow("studio_evidence_source_required");
    await command("decision", {
      ...decision,
      evidence_checks: [
        {
          classification: "Recommendation",
          claim: "No measured results are claimed",
          source: "unavailable",
          collectedAt: "",
        },
      ],
    });
    const audit = await db.query<{ body: { evidenceChecks: unknown[] } }>(
      "select body from seo_studio_records where registry_key=$1 order by version desc limit 1",
      [`task-history:${id(t)}`],
    );
    expect(audit.rows[0]?.body.evidenceChecks).toHaveLength(1);
    await expect(
      command("decision", {
        ...ref(t),
        reviewer_agent: 1,
        decision: "Completed",
        reason: "Generated output",
      }),
    ).rejects.toThrow("studio_verification_required");
  });
});
