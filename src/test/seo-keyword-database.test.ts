// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
const ADMIN = "11111111-1111-4111-8111-111111111111",
  C = "22222222-2222-4222-8222-222222222222",
  OTHER = "33333333-3333-4333-8333-333333333333";
let db: PGlite;
const item = (keyword = "chat online") => ({
  keyword,
  intent: "informational",
  topic: "chat",
  audience: "adults",
  priority: "P1",
  source: "Manual research",
  researched_at: "2026-12-22",
  evidence: [
    {
      url: "https://example.com/research",
      retrieved_at: "2026-12-22",
      note: "Observed search topic",
    },
  ],
});
async function cmd(action: string, data: Record<string, unknown>) {
  const r = await db.query<{ v: Record<string, unknown> }>(
    "select seo_keyword_command($1,$2::jsonb) v",
    [action, JSON.stringify({ campaign_id: C, reason: "Reviewed source evidence", ...data })],
  );
  return r.rows[0]?.v;
}
async function add(keyword = "chat online") {
  const r = await cmd("import", { keywords: [item(keyword)] });
  return (r as unknown as Array<Record<string, unknown>>)[0]!;
}
const ref = (k: Record<string, unknown>) => ({ id: k["id"], version: k["version"] });
async function approved(keyword = "approved chat") {
  let k = await add(keyword);
  k = (await cmd("submit", ref(k)))!;
  return (await cmd("review", {
    ...ref(k),
    reviewer_agent: 1,
    decision: "approved",
    verification: "unverified",
  }))!;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE FUNCTION current_user_has_role(text) RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='${ADMIN}'::uuid$$;
CREATE FUNCTION seo_private_require_admin() RETURNS uuid LANGUAGE plpgsql AS $$BEGIN IF NOT coalesce(current_user_has_role('admin'),false) THEN RAISE EXCEPTION 'seo_admin_required'; END IF; RETURN auth.uid(); END$$;
CREATE FUNCTION seo_studio_touch() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now();RETURN NEW;END$$;
CREATE FUNCTION seo_private_block_mutation() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'immutable';END$$;
CREATE TABLE seo_studio_campaigns(id uuid PRIMARY KEY,country text,language text,created_at timestamptz DEFAULT now());
CREATE TABLE seo_studio_tasks(id uuid PRIMARY KEY,campaign_id uuid,agent int,version int);
CREATE TABLE seo_studio_runs(id uuid PRIMARY KEY,task_id uuid,task_version int,status text);
CREATE TABLE seo_studio_decisions(task_id uuid,task_version int,reviewer_agent int,decision text);
CREATE TABLE seo_contents(id uuid PRIMARY KEY,content_type text,slug text,status text);
CREATE TABLE seo_studio_settings(execution_enabled boolean); INSERT INTO seo_studio_settings VALUES(false);
INSERT INTO seo_studio_campaigns VALUES('${C}','IN','en',now()),('${OTHER}','PK','ur',now());
SELECT set_config('test.uid','${ADMIN}',false);`);
  for (const name of readdirSync("supabase/migrations").sort()) {
    const sql = readFileSync(`supabase/migrations/${name}`, "utf8");
    if (
      sql.includes("CREATE TABLE public.seo_keyword_clusters") ||
      sql.includes("seo_keyword_private")
    )
      await db.exec(sql);
  }
}, 120000);
afterAll(() => db.close());
it("persists research with unavailable metrics and immutable revision history", async () => {
  const k = await add();
  expect(k["metrics"]).toEqual({});
  const r = await db.query("select * from seo_keyword_history where keyword_id=$1", [k["id"]]);
  expect(r.rows).toHaveLength(1);
  await expect(db.query("update seo_keyword_history set reason='changed'")).rejects.toThrow(
    "immutable",
  );
});
it("requires evidence and provider provenance for metrics", async () => {
  await expect(
    cmd("import", { keywords: [{ ...item("bad metrics"), metrics: { volume: { value: 1000 } } }] }),
  ).rejects.toThrow("keyword_metric_provenance_required");
  await expect(
    cmd("import", { keywords: [{ ...item("bad evidence"), evidence: [] }] }),
  ).rejects.toThrow("keyword_evidence_required");
});
it("binds Director review to exact versions and submitted status", async () => {
  const k = await add("review workflow");
  await expect(
    cmd("review", { ...ref(k), reviewer_agent: 1, decision: "approved" }),
  ).rejects.toThrow("keyword_director_review_required");
  const sub = (await cmd("submit", ref(k)))!;
  await expect(
    cmd("review", { ...ref(k), reviewer_agent: 1, decision: "approved" }),
  ).rejects.toThrow("keyword_stale_version");
  await expect(
    cmd("review", { ...ref(sub), reviewer_agent: 2, decision: "approved" }),
  ).rejects.toThrow("keyword_director_review_required");
});
it("prevents cross-campaign operations", async () => {
  const k = await add("isolated");
  await expect(cmd("submit", { ...ref(k), campaign_id: OTHER })).rejects.toThrow(
    "keyword_stale_version",
  );
});
it("rejects unrelated clusters and permits a matching cluster", async () => {
  const k = await approved("cluster chat");
  const cl = (await cmd("cluster", {
    name: "Chat",
    primary_keyword: "cluster chat",
    topic: "travel",
    audience: "adults",
    intent: "informational",
    content_type: "landing_page",
    priority: "P1",
  }))!;
  await expect(
    cmd("assign_cluster", { ...ref(k), cluster_id: cl["id"], cluster_role: "primary" }),
  ).rejects.toThrow("keyword_unrelated_cluster");
  const good = (await cmd("cluster", {
    name: "Related chat",
    primary_keyword: "cluster chat",
    topic: "chat",
    audience: "adults",
    intent: "informational",
    content_type: "landing_page",
    priority: "P1",
  }))!;
  expect(
    (await cmd("assign_cluster", { ...ref(k), cluster_id: good["id"], cluster_role: "primary" }))?.[
      "cluster_id"
    ],
  ).toBe(good["id"]);
});
it("maps only approved keywords to existing URLs", async () => {
  const draft = await add("draft mapping");
  await expect(cmd("map", { ...ref(draft), target_url: "/chatroom" })).rejects.toThrow(
    "keyword_approved_required",
  );
  const k = await approved("map chat");
  await expect(cmd("map", { ...ref(k), target_url: "/invented" })).rejects.toThrow(
    "keyword_target_invalid",
  );
  expect((await cmd("map", { ...ref(k), target_url: "/chatroom" }))?.["target_url"]).toBe(
    "/chatroom",
  );
});
it("stores dated sourced rankings and rejects future observations", async () => {
  let k = await approved("rank chat");
  k = (await cmd("map", { ...ref(k), target_url: "/games" }))!;
  await expect(
    cmd("ranking", {
      ...ref(k),
      engine: "Google",
      device: "mobile",
      position: 2,
      observed_at: "2099-01-01",
      provider: "Manual SERP observation",
      source_url: "https://example.com",
      evidence: "Checked matching market",
    }),
  ).rejects.toThrow();
  await cmd("ranking", {
    ...ref(k),
    engine: "Google",
    device: "mobile",
    position: 2,
    observed_at: "2026-12-22",
    provider: "Manual SERP observation",
    source_url: "https://example.com",
    evidence: "Checked matching market",
  });
  expect(
    (await db.query("select * from seo_keyword_rankings where keyword_id=$1", [k["id"]])).rows,
  ).toHaveLength(1);
});
it("filters and counts real saved records", async () => {
  const r = await db.query<{
    v: { total: number; keywords: unknown[]; counts: { researched: number } };
  }>("select seo_keyword_snapshot($1,$2) v", [C, "isolated"]);
  expect(r.rows[0]?.v.total).toBe(1);
  expect(r.rows[0]?.v.counts.researched).toBeGreaterThan(0);
});
it("denies non-admin and anonymous access and browser writes", async () => {
  await db.exec(`SELECT set_config('test.uid','${OTHER}',false)`);
  await expect(cmd("import", { keywords: [item("denied")] })).rejects.toThrow("seo_admin_required");
  await db.exec("SET ROLE anon");
  await expect(db.query("select seo_keyword_snapshot()")).rejects.toThrow();
  await db.exec("RESET ROLE;SET ROLE authenticated");
  await expect(db.query("insert into seo_keywords(keyword) values('blocked')")).rejects.toThrow(
    "permission denied",
  );
  await db.exec(`RESET ROLE;SELECT set_config('test.uid','${ADMIN}',false)`);
});
it("rejects an omitted expected version", async () => {
  const k = await add("missing version");
  await expect(cmd("submit", { id: k["id"] })).rejects.toThrow("keyword_stale_version");
});
it("new research revisions clear old approval and URL ownership", async () => {
  let k = await approved("revision chat");
  k = (await cmd("map", { ...ref(k), target_url: "/chatroom" }))!;
  const next = (await cmd("revise", {
    ...ref(k),
    keyword: { ...item("revision chat"), opportunity: "New documented research" },
  }))!;
  expect(next["status"]).toBe("draft");
  expect(next["version"]).toBe(Number(k["version"]) + 1);
  expect(next["target_url"]).toBe("");
  expect(next["reviewed_by"]).toBeNull();
});
it("prevents conflicting URL ownership across campaigns", async () => {
  let k = await approved("shared ownership");
  k = (await cmd("map", { ...ref(k), target_url: "/chatroom" }))!;
  await db.exec(`UPDATE seo_studio_campaigns SET country='IN',language='en' WHERE id='${OTHER}'`);
  const other = (await cmd("import", {
    campaign_id: OTHER,
    keywords: [item("shared ownership")],
  })) as unknown as Array<Record<string, unknown>>;
  let o = other[0]!;
  o = (await cmd("submit", { ...ref(o), campaign_id: OTHER }))!;
  o = (await cmd("review", {
    ...ref(o),
    campaign_id: OTHER,
    reviewer_agent: 1,
    decision: "approved",
  }))!;
  await expect(cmd("map", { ...ref(o), campaign_id: OTHER, target_url: "/games" })).rejects.toThrow(
    "keyword_cannibalization",
  );
});
