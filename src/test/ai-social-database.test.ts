// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { AI_DRAFT_BODY_MAX } from "@/lib/ai-social/contracts";
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  ADMIN = "33333333-3333-4333-8333-333333333333",
  GENERAL_ADMIN = "55555555-5555-4555-8555-555555555555",
  P = "44444444-4444-4444-8444-444444444444";
let db: PGlite;
async function actor(id: string) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
const input = (extra: Record<string, unknown> = {}) => ({
  feature: "poetry",
  prompt: "Write friendship poetry",
  language: "English",
  tone: "Friendly",
  category: "Short poetry",
  variations: 1,
  requestId: crypto.randomUUID(),
  consent: true,
  profileId: null,
  conversationId: null,
  sourceId: null,
  ...extra,
});
async function call(name: string, p: unknown) {
  return (
    await db.query<{ r: Record<string, unknown> }>(`select public.${name}($1::jsonb) r`, [
      JSON.stringify(p),
    ])
  ).rows[0]!.r;
}
async function enable(feature = "poetry") {
  await db.exec(
    `UPDATE ai_social_private.settings SET enabled=true,daily_budget=1000000000,monthly_budget=10000000000; UPDATE ai_social_private.configs SET enabled=true,input_price=1000000,output_price=1000000,daily_budget=100000000,monthly_budget=1000000000 WHERE feature='${feature}';`,
  );
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE SCHEMA chat_private;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION system_is_config_admin() RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='33333333-3333-4333-8333-333333333333'::uuid$$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text);INSERT INTO profiles VALUES('${A}','A'),('${B}','B'),('${ADMIN}','Admin'),('${GENERAL_ADMIN}','General admin');
 CREATE TABLE chat_conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pair_key text UNIQUE,created_at timestamptz DEFAULT now(),last_message_at timestamptz);
 CREATE TABLE chat_conversation_members(conversation_id uuid REFERENCES chat_conversations,user_id uuid REFERENCES profiles,PRIMARY KEY(conversation_id,user_id));
 CREATE TABLE chat_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),seq bigserial,conversation_id uuid REFERENCES chat_conversations,sender_user_id uuid,sender_name text CHECK(sender_name IS NULL OR length(sender_name)<=40),client_message_id uuid,kind text,body text,created_at timestamptz DEFAULT now(),deleted_at timestamptz);
 CREATE TABLE social_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),body text CHECK(length(body)<=5000),actor uuid);
 CREATE TABLE test_restrictions(actor uuid PRIMARY KEY);CREATE TABLE test_blocks(conversation uuid PRIMARY KEY);
 CREATE TABLE test_rate_denials(key text PRIMARY KEY);CREATE TABLE test_delivery_failures(conversation uuid PRIMARY KEY);
 CREATE FUNCTION chat_private.hit_rate_limit(k text,a text) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF EXISTS(SELECT 1 FROM test_rate_denials WHERE key=k) THEN RAISE EXCEPTION 'rate_limited';END IF;END$$;
 CREATE FUNCTION chat_private.has_role(a uuid,r text) RETURNS boolean LANGUAGE sql AS $$SELECT a='${ADMIN}'::uuid OR a='${GENERAL_ADMIN}'::uuid$$;
 CREATE FUNCTION chat_private.is_restricted(r text,a uuid,g uuid,room uuid) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM test_restrictions WHERE actor=a)$$;
 CREATE FUNCTION chat_private.dm_privacy(a uuid) RETURNS text LANGUAGE sql AS $$SELECT 'all'::text$$;
 CREATE FUNCTION chat_private.dm_block_reason(c uuid,a uuid) RETURNS text LANGUAGE sql AS $$SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chat_conversation_members WHERE conversation_id=c AND user_id=a) OR EXISTS(SELECT 1 FROM test_blocks WHERE conversation=c) THEN 'forbidden' ELSE NULL END$$;
 CREATE FUNCTION chat_assert_messaging_permission(k text,a uuid,d boolean) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF EXISTS(SELECT 1 FROM test_restrictions WHERE actor=a) THEN RAISE EXCEPTION 'restricted';END IF;END$$;
 CREATE FUNCTION chat_send_message(room uuid,c uuid,a uuid,g uuid,client uuid,b text,reply uuid,att jsonb) RETURNS chat_messages LANGUAGE plpgsql AS $$DECLARE m chat_messages;BEGIN IF EXISTS(SELECT 1 FROM test_delivery_failures WHERE conversation=c) THEN RAISE EXCEPTION 'delivery_failed';END IF;IF chat_private.dm_block_reason(c,a) IS NOT NULL THEN RAISE EXCEPTION 'blocked';END IF;INSERT INTO chat_messages(conversation_id,sender_user_id,sender_name,client_message_id,kind,body) VALUES(c,a,'A',client,'text',b) RETURNING * INTO m;RETURN m;END$$;
 CREATE FUNCTION social_execute(a text,p jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$DECLARE i uuid;BEGIN INSERT INTO social_entries(body,actor) VALUES(p->>'body',auth.uid()) RETURNING id INTO i;RETURN jsonb_build_object('id',i,'saved',true);END$$;`);
  await db.exec(readFileSync("docs/ai-social/AI_SOCIAL_PREPARED.sql", "utf8"));
  await actor(A);
});
afterAll(async () => {
  await db.close();
});
describe.sequential("isolated durable AI authorization and budgets", () => {
  it("starts disabled and denies anonymous access", async () => {
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_disabled");
    await actor("");
    await expect(db.query("select ai_social_snapshot(false,null)")).rejects.toThrow(
      "ai_unauthorized",
    );
    await actor(A);
  });
  it("does not give members administrative controls", async () => {
    await expect(
      call("ai_social_command", { action: "master", enabled: true, version: 1 }),
    ).rejects.toThrow("ai_admin_required");
    await expect(db.query("select ai_social_snapshot(true,null)")).rejects.toThrow(
      "ai_admin_required",
    );
  });
  it("requires configuration administration for master and schedule changes", async () => {
    await actor(GENERAL_ADMIN);
    await expect(
      call("ai_social_command", { action: "master", enabled: true, version: 1 }),
    ).rejects.toThrow("ai_admin_required");
    await expect(
      call("ai_social_command", {
        action: "schedule",
        id: crypto.randomUUID(),
        prompt: "Not authorized",
        language: "English",
        intervalHours: 24,
        enabled: true,
        version: 0,
      }),
    ).rejects.toThrow("ai_admin_required");
    await actor(A);
  });
  it("requires consent and respects restrictions", async () => {
    await enable();
    await expect(call("ai_social_begin", input({ consent: false }))).rejects.toThrow(
      "ai_invalid_input",
    );
    await db.exec(`INSERT INTO test_restrictions VALUES('${A}')`);
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_restricted");
    await db.exec("DELETE FROM test_restrictions");
  });
  it("deduplicates identical requests and rejects reused payloads", async () => {
    const p = input();
    const first = await call("ai_social_begin", p);
    expect(first["existing"]).toBe(false);
    const again = await call("ai_social_begin", p);
    expect(again["existing"]).toBe(true);
    expect(again["id"]).toBe(first["id"]);
    await expect(call("ai_social_begin", { ...p, prompt: "Different" })).rejects.toThrow(
      "ai_request_reused",
    );
    await db.query("select ai_social_finish($1,$2,'{}','test_complete',false)", [
      A,
      first["id"],
    ]);
  });
  it("enforces feature daily and monthly budgets before calls", async () => {
    await db.exec("UPDATE ai_social_private.configs SET daily_budget=1 WHERE feature='poetry'");
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_budget_exceeded");
    await enable();
    await db.exec("UPDATE ai_social_private.configs SET monthly_budget=1 WHERE feature='poetry'");
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_budget_exceeded");
    await enable();
  });
  it("enforces per-user request quota", async () => {
    await db.exec("UPDATE ai_social_private.configs SET user_daily_limit=1 WHERE feature='poetry'");
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_user_quota");
    await db.exec(
      "UPDATE ai_social_private.configs SET user_daily_limit=100 WHERE feature='poetry'",
    );
  });
  it("keeps unknown outcomes reserved and releases definite rejection", async () => {
    const first = await call("ai_social_begin", input());
    await db.query("select ai_social_finish($1,$2,'{}','timeout',true)", [A, first["id"]]);
    expect(
      (
        await db.query<{ cost: number; status: string }>(
          "select cost,status from ai_social_private.runs where id=$1",
          [first["id"]],
        )
      ).rows[0],
    ).toMatchObject({ status: "unknown", cost: 150500 });
    const second = await call("ai_social_begin", input());
    await db.query("select ai_social_finish($1,$2,'{}','authentication',false)", [A, second["id"]]);
    expect(
      (
        await db.query<{ cost: number }>("select cost from ai_social_private.runs where id=$1", [
          second["id"],
        ])
      ).rows[0]?.cost,
    ).toBe(0);
  });
  it("saves drafts, accounts actual tokens and isolates owner reads", async () => {
    const r = await call("ai_social_begin", input());
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      A,
      r["id"],
      JSON.stringify({
        variations: ["A unique friendship poem."],
        inputTokens: 100,
        outputTokens: 50,
        language: "English",
        category: "Friendship",
      }),
    ]);
    const snap = (
      await db.query<{ r: { drafts: unknown[] } }>("select ai_social_snapshot(false,null) r")
    ).rows[0]!.r;
    expect(snap.drafts).toHaveLength(1);
    await actor(B);
    expect(
      (await db.query<{ r: { drafts: unknown[] } }>("select ai_social_snapshot(false,null) r"))
        .rows[0]!.r.drafts,
    ).toHaveLength(0);
    await actor(A);
  });
  it("requires exact-version administrator review before feed sharing", async () => {
    const d = (await db.query<{ id: string }>("select id from ai_social_private.drafts limit 1"))
      .rows[0]!.id;
    const cmd = { action: "draft", id: d, version: 1, body: "A unique friendship poem." };
    await expect(call("ai_social_command", { ...cmd, operation: "publish" })).rejects.toThrow(
      "ai_exact_approval_required",
    );
    await call("ai_social_command", { ...cmd, operation: "submit" });
    await actor(ADMIN);
    await call("ai_social_command", { ...cmd, operation: "approve" });
    await call("ai_social_command", {
      ...cmd,
      operation: "edit",
      body: "An edited unique friendship poem.",
    });
    await expect(
      call("ai_social_command", { ...cmd, version: 2, operation: "publish" }),
    ).rejects.toThrow("ai_exact_approval_required");
    await call("ai_social_command", { ...cmd, version: 2, operation: "submit" });
    await call("ai_social_command", { ...cmd, version: 2, operation: "approve" });
    await call("ai_social_command", { ...cmd, version: 2, operation: "publish" });
    expect(
      (await db.query<{ body: string }>("select body from social_entries")).rows[0]?.body,
    ).toContain("[AI-generated · reviewed]");
    await actor(A);
  });
  it("preserves the member author and accepts the longest editable draft", async () => {
    const r = await call("ai_social_begin", input());
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      A,
      r["id"],
      JSON.stringify({
        variations: ["Long draft seed"],
        inputTokens: 10,
        outputTokens: 10,
        language: "English",
        category: "Long poetry",
      }),
    ]);
    const d = (
      await db.query<{ id: string }>("select id from ai_social_private.drafts where run=$1", [
        r["id"],
      ])
    ).rows[0]!.id;
    const body = "x".repeat(AI_DRAFT_BODY_MAX);
    await call("ai_social_command", {
      action: "draft",
      id: d,
      version: 1,
      operation: "edit",
      body,
    });
    await call("ai_social_command", {
      action: "draft",
      id: d,
      version: 2,
      operation: "submit",
      body,
    });
    await actor(ADMIN);
    await call("ai_social_command", {
      action: "draft",
      id: d,
      version: 2,
      operation: "approve",
      body,
    });
    await call("ai_social_command", {
      action: "draft",
      id: d,
      version: 2,
      operation: "publish",
      body,
    });
    const published = (
      await db.query<{ body: string; actor: string }>(
        "select s.body,s.actor from ai_social_private.drafts d join social_entries s on s.id=d.published_entry where d.id=$1",
        [d],
      )
    ).rows[0];
    expect(published?.actor).toBe(A);
    expect(published?.body).toHaveLength(5000);
    await actor(A);
  });
  it("stores friend continuity only in canonical chat tables", async () => {
    await enable("friends");
    await actor(ADMIN);
    await call("ai_social_command", {
      action: "profile",
      profile: {
        id: P,
        name: "Helpful AI",
        bio: "AI persona",
        personality: "Helpful",
        instructions: "Be concise",
        enabled: true,
        version: 0,
      },
    });
    await actor(A);
    const r = await call("ai_social_begin", input({ feature: "friends", profileId: P }));
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      A,
      r["id"],
      JSON.stringify({ variations: ["Hello friend."], inputTokens: 100, outputTokens: 20 }),
    ]);
    const next = await call(
      "ai_social_begin",
      input({ feature: "friends", profileId: P, prompt: "Remember our greeting" }),
    );
    expect(next["history"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ content: "Write friendship poetry" }),
        expect.objectContaining({ content: expect.stringContaining("Hello friend") }),
      ]),
    );
    await db.query("select ai_social_finish($1,$2,'{}','test_complete',false)", [A, next["id"]]);
    expect(
      (await db.query<{ n: number }>("select count(*)::int n from chat_conversations")).rows[0]?.n,
    ).toBe(1);
    await actor(ADMIN);
    await call("ai_social_command", {
      action: "profile",
      profile: {
        id: P,
        name: "L".repeat(40),
        bio: "AI persona",
        personality: "Helpful",
        instructions: "Be concise",
        enabled: true,
        version: 1,
      },
    });
    await actor(A);
    const longNameRun = await call(
      "ai_social_begin",
      input({ feature: "friends", profileId: P, prompt: "Use your long name" }),
    );
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      A,
      longNameRun["id"],
      JSON.stringify({ variations: ["Long names are safe."], inputTokens: 10, outputTokens: 10 }),
    ]);
    const sender = (
      await db.query<{ sender_name: string }>(
        "select sender_name from chat_messages where client_message_id=$1",
        [longNameRun["id"]],
      )
    ).rows[0];
    expect(sender?.sender_name).toHaveLength(40);
    expect(sender?.sender_name).toBe(`${"L".repeat(35)} · AI`);
  });
  it("requires DM opt-in and prevents AI loops and double replies", async () => {
    await enable("dm");
    const c = (
      await db.query<{ id: string }>(
        "insert into chat_conversations(pair_key) values('dm-test') returning id",
      )
    ).rows[0]!.id;
    await db.query("insert into chat_conversation_members values($1,$2),($1,$3)", [c, A, B]);
    const src = (
      await db.query<{ id: string }>(
        "insert into chat_messages(conversation_id,sender_user_id,kind,body) values($1,$2,'text','Hi') returning id",
        [c, B],
      )
    ).rows[0]!.id;
    const p = input({ feature: "dm", conversationId: c, sourceId: src });
    await expect(call("ai_social_begin", p)).rejects.toThrow("ai_consent_required");
    await call("ai_social_command", {
      action: "consent",
      conversationId: c,
      enabled: true,
      automatic: true,
      consent: true,
    });
    await expect(call("ai_social_begin", p)).rejects.toThrow("ai_participant_consent_required");
    const oneSided = (
      await db.query<{ r: { consents: { participantConsent: boolean }[] } }>(
        "select ai_social_snapshot(false,null) r",
      )
    ).rows[0]!.r;
    expect(oneSided.consents[0]?.participantConsent).toBe(false);
    await actor(B);
    await call("ai_social_command", {
      action: "consent",
      conversationId: c,
      enabled: true,
      automatic: true,
      consent: true,
    });
    await actor(A);
    const r = await call("ai_social_begin", p);
    await expect(call("ai_social_begin", { ...p, requestId: crypto.randomUUID() })).rejects.toThrow(
      "ai_duplicate_reply",
    );
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      A,
      r["id"],
      JSON.stringify({ variations: ["Hello."], inputTokens: 100, outputTokens: 10 }),
    ]);
    expect(
      (
        await db.query<{ body: string }>(
          "select body from chat_messages where client_message_id=$1",
          [r["id"]],
        )
      ).rows[0]?.body,
    ).toContain("[AI-assisted reply]");
    await expect(
      call("ai_social_begin", input({ feature: "dm", conversationId: c, sourceId: r["id"] })),
    ).rejects.toThrow("ai_source_invalid");
  });
  it("resolves failed delivery, retains measured cost and permits a manual retry", async () => {
    const c = (
      await db.query<{ id: string }>("select id from chat_conversations where pair_key='dm-test'")
    ).rows[0]!.id;
    const src = (
      await db.query<{ id: string }>(
        "insert into chat_messages(conversation_id,sender_user_id,kind,body) values($1,$2,'text','Delivery retry') returning id",
        [c, B],
      )
    ).rows[0]!.id;
    const p = input({ feature: "dm", conversationId: c, sourceId: src, requestId: src });
    await db.query("insert into test_delivery_failures values($1)", [c]);
    const r = await call("ai_social_begin", p);
    const failed = (
      await db.query<{ r: { status: string; retryable: boolean } }>(
        "select ai_social_finish($1,$2,$3,null,true) r",
        [
          A,
          r["id"],
          JSON.stringify({ variations: ["Retry me"], inputTokens: 100, outputTokens: 10 }),
        ],
      )
    ).rows[0]!.r;
    expect(failed).toMatchObject({ status: "failed", retryable: true });
    const stored = (
      await db.query<{ status: string; cost: number; error_code: string }>(
        "select status,cost,error_code from ai_social_private.runs where id=$1",
        [r["id"]],
      )
    ).rows[0];
    expect(stored).toMatchObject({ status: "failed", error_code: "delivery_failed" });
    expect(Number(stored?.cost)).toBe(110);
    await db.query("delete from test_delivery_failures where conversation=$1", [c]);
    const retry = await call("ai_social_begin", { ...p, requestId: crypto.randomUUID() });
    expect(retry["existing"]).toBe(false);
    const completed = (
      await db.query<{ r: { status: string } }>("select ai_social_finish($1,$2,$3,null,true) r", [
        A,
        retry["id"],
        JSON.stringify({ variations: ["Retried"], inputTokens: 100, outputTokens: 10 }),
      ])
    ).rows[0]!.r;
    expect(completed.status).toBe("completed");
  });
  it("revoked consent suppresses in-flight AI delivery without erasing cost", async () => {
    const c = (
      await db.query<{ id: string }>("select id from chat_conversations where pair_key='dm-test'")
    ).rows[0]!.id;
    const src = (
      await db.query<{ id: string }>(
        "insert into chat_messages(conversation_id,sender_user_id,kind,body) values($1,$2,'text','New message') returning id",
        [c, B],
      )
    ).rows[0]!.id;
    const r = await call(
      "ai_social_begin",
      input({ feature: "dm", conversationId: c, sourceId: src }),
    );
    await call("ai_social_command", {
      action: "consent",
      conversationId: c,
      enabled: false,
      automatic: false,
      consent: false,
    });
    const out = (
      await db.query<{ r: { status: string } }>("select ai_social_finish($1,$2,$3,null,true) r", [
        A,
        r["id"],
        JSON.stringify({ variations: ["Suppressed"], inputTokens: 10, outputTokens: 10 }),
      ])
    ).rows[0]!.r;
    expect(out.status).toBe("suppressed");
    expect(
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from chat_messages where client_message_id=$1",
          [r["id"]],
        )
      ).rows[0]?.n,
    ).toBe(0);
  });
  it("excludes a revoked participant and lets restricted members opt out", async () => {
    const c = (
      await db.query<{ id: string }>("select id from chat_conversations where pair_key='dm-test'")
    ).rows[0]!.id;
    await actor(A);
    await call("ai_social_command", {
      action: "consent",
      conversationId: c,
      enabled: true,
      automatic: true,
      consent: true,
    });
    const src = (
      await db.query<{ id: string }>(
        "insert into chat_messages(conversation_id,sender_user_id,kind,body) values($1,$2,'text','Participant revocation') returning id",
        [c, B],
      )
    ).rows[0]!.id;
    const r = await call(
      "ai_social_begin",
      input({ feature: "dm", conversationId: c, sourceId: src, requestId: src }),
    );
    await actor(B);
    await call("ai_social_command", {
      action: "consent",
      conversationId: c,
      enabled: false,
      automatic: true,
      consent: false,
    });
    await actor(A);
    const out = (
      await db.query<{ r: { status: string } }>("select ai_social_finish($1,$2,$3,null,true) r", [
        A,
        r["id"],
        JSON.stringify({ variations: ["Must not send"], inputTokens: 10, outputTokens: 10 }),
      ])
    ).rows[0]!.r;
    expect(out.status).toBe("suppressed");
    await expect(
      call("ai_social_begin", {
        ...input({ feature: "dm", conversationId: c, sourceId: src }),
        requestId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("ai_participant_consent_required");
    await db.query("insert into test_restrictions values($1)", [A]);
    await expect(
      call("ai_social_command", {
        action: "consent",
        conversationId: c,
        enabled: false,
        automatic: true,
        consent: false,
      }),
    ).resolves.toMatchObject({ saved: true });
    await db.exec("delete from test_restrictions");
  });
  it("browser roles cannot read private tables or forge completion", async () => {
    const rows = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('authenticated','public.ai_social_finish(uuid,uuid,jsonb,text,boolean)','execute') allowed",
    );
    expect(rows.rows[0]?.allowed).toBe(false);
    expect(
      (
        await db.query<{ allowed: boolean }>(
          "select has_schema_privilege('authenticated','ai_social_private','usage') allowed",
        )
      ).rows[0]?.allowed,
    ).toBe(false);
    expect(
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='ai_social_private' and c.relkind='r' and not c.relrowsecurity",
        )
      ).rows[0]?.n,
    ).toBe(0);
  });
  it("enforces immutable audit records and least-privileged service access", async () => {
    await expect(db.exec("update ai_social_private.audit set action='tampered'")).rejects.toThrow(
      "ai_audit_immutable",
    );
    await expect(db.exec("delete from ai_social_private.audit")).rejects.toThrow(
      "ai_audit_immutable",
    );
    await expect(db.exec("truncate ai_social_private.audit")).rejects.toThrow(
      "ai_audit_immutable",
    );
    const privileges = await db.query<{ allowed: boolean }>(
      "select has_table_privilege('service_role','ai_social_private.audit','select') allowed",
    );
    expect(privileges.rows[0]?.allowed).toBe(false);
    expect(
      (
        await db.query<{ allowed: boolean }>(
          "select has_function_privilege('service_role','public.ai_social_finish(uuid,uuid,jsonb,text,boolean)','execute') allowed",
        )
      ).rows[0]?.allowed,
    ).toBe(true);
    await db.exec("set role service_role");
    try {
      await expect(db.query("select * from ai_social_private.audit")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
  it("reuses the existing message-rate policy on independent AI buckets", async () => {
    await actor(A);
    await db.query("insert into test_rate_denials values($1)", [`ai:${A}:poetry`]);
    await expect(call("ai_social_begin", input())).rejects.toThrow("rate_limited");
    await db.exec("DELETE FROM test_rate_denials");
  });
  it("global spending limits span all AI features", async () => {
    await db.exec("UPDATE ai_social_private.settings SET daily_budget=1");
    await expect(call("ai_social_begin", input())).rejects.toThrow("ai_budget_exceeded");
    await enable();
  });
  it("schedules require administrator ownership and claim only once", async () => {
    await actor(ADMIN);
    await enable("feed");
    const id = crypto.randomUUID();
    await call("ai_social_command", {
      action: "schedule",
      id,
      prompt: "Friendship question",
      language: "English",
      intervalHours: 24,
      enabled: true,
      version: 0,
    });
    const one = (await db.query<{ r: unknown }>("select ai_social_scheduled_begin() r")).rows[0]!.r;
    expect(one).toMatchObject({
      actor: ADMIN,
      input: expect.objectContaining({ feature: "feed", consent: true }),
    });
    expect(
      (await db.query<{ r: unknown }>("select ai_social_scheduled_begin() r")).rows[0]?.r,
    ).toBeNull();
    const scheduledRun = (
      await db.query<{ id: string }>(
        "select id from ai_social_private.runs where actor=$1 and status='running' order by created_at desc limit 1",
        [ADMIN],
      )
    ).rows[0]!.id;
    await db.query("select ai_social_finish($1,$2,$3,null,true)", [
      ADMIN,
      scheduledRun,
      JSON.stringify({
        variations: ["Scheduled draft"],
        inputTokens: 10,
        outputTokens: 10,
        language: "English",
        category: "Scheduled draft",
      }),
    ]);
    await actor(A);
  });
  it("database entrypoints reject malformed prompt types and posted identities", async () => {
    await actor(A);
    await enable();
    await expect(call("ai_social_begin", input({ prompt: null }))).rejects.toThrow(
      "ai_invalid_input",
    );
    await expect(call("ai_social_begin", input({ prompt: ["unsafe"] }))).rejects.toThrow(
      "ai_invalid_input",
    );
    await expect(call("ai_social_begin", input({ actor: B }))).rejects.toThrow("ai_invalid_input");
  });
  it("guards non-destructive rollback and rejects an installer rerun", async () => {
    const rollback = readFileSync("docs/ai-social/AI_SOCIAL_ROLLBACK.sql", "utf8");
    await expect(db.exec(rollback)).rejects.toThrow("ai_social_rollback_confirmation_required");
    await db.exec("rollback");
    await db.exec("select set_config('ai_social.rollback_confirmed','disable-and-preserve',false)");
    await db.exec(rollback);
    const publicFunctions = (
      await db.query<{ n: number }>(
        "select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'ai_social_%'",
      )
    ).rows[0]?.n;
    expect(publicFunctions).toBe(0);
    expect(
      (
        await db.query<{ enabled: boolean }>(
          "select enabled from ai_social_private.settings where singleton=true",
        )
      ).rows[0]?.enabled,
    ).toBe(false);
    await expect(db.exec(readFileSync("docs/ai-social/AI_SOCIAL_PREPARED.sql", "utf8"))).rejects.toThrow(
      "ai_social_already_installed",
    );
  });
});
