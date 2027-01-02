// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { defaultRoomSettings } from "@/lib/ai-chatroom/contracts";
const ADMIN = "11111111-1111-4111-8111-111111111111",
  HUMAN = "22222222-2222-4222-8222-222222222222",
  ROOM = "33333333-3333-4333-8333-333333333333",
  PRIVATE = "44444444-4444-4444-8444-444444444444";
let db: PGlite;
async function query<T = Record<string, unknown>>(sql: string, args: unknown[] = []) {
  return (await db.query<T>(sql, args)).rows;
}
async function cmd(p: unknown) {
  return query("select ai_room_command($1::jsonb)", [JSON.stringify(p)]);
}
async function enable() {
  await db.exec("select ai_room_verify_model('scalemax','gpt-6.1-terra')");
  await cmd({
    action: "settings",
    settings: {
      ...defaultRoomSettings,
      enabled: true,
      inputPrice: 1000000,
      outputPrice: 1000000,
      version: (
        await query<{ data: typeof defaultRoomSettings }>(
          "select data from ai_room_private.settings",
        )
      )[0]!.data.version,
    },
  });
}
async function human(text = "How are you?") {
  return (
    await query<{ id: string }>(
      "insert into chat_messages(room_id,sender_user_id,body) values($1,$2,$3) returning id",
      [ROOM, HUMAN, text],
    )
  )[0]!.id;
}
async function claim() {
  return (await query<{ r: Record<string, unknown> | null }>("select ai_room_claim() r"))[0]!.r;
}
async function finish(id: string) {
  return query("select ai_room_finish($1,$2::jsonb,null,false)", [
    id,
    JSON.stringify({
      text: "Hello, happy to chat!",
      inputTokens: 100,
      outputTokens: 20,
      firstTokenMs: 12,
      providerGenerationMs: 37,
    }),
  ]);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE SCHEMA chat_private;CREATE SCHEMA realtime;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION system_is_config_admin() RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='${ADMIN}'::uuid$$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,raw_app_meta_data jsonb,banned_until timestamptz);
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,bio text,gender text);
 CREATE TABLE user_roles(user_id uuid,role text);
 CREATE TABLE chat_rooms(id uuid PRIMARY KEY,name text,visibility text,archived_at timestamptz,sort_order int DEFAULT 0);
 INSERT INTO chat_rooms VALUES('${ROOM}','Lobby','public',null,0),('${PRIVATE}','Private','private',null,0);
 INSERT INTO profiles VALUES('${HUMAN}','Human',null,null);
 CREATE TABLE chat_room_members(room_id uuid,user_id uuid,PRIMARY KEY(room_id,user_id));
 CREATE TABLE chat_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),seq bigint GENERATED ALWAYS AS IDENTITY,room_id uuid,conversation_id uuid,sender_user_id uuid,sender_guest_id uuid,client_message_id uuid DEFAULT gen_random_uuid(),body text,kind text DEFAULT 'text',deleted_at timestamptz,created_at timestamptz DEFAULT now());
 CREATE TABLE chat_user_presence(presence_key text PRIMARY KEY,user_id uuid,room_id uuid,status text DEFAULT 'online',last_seen_at timestamptz DEFAULT now());
 CREATE TABLE restrictions(user_id uuid,kind text);
 CREATE FUNCTION realtime.send(jsonb,text,text,boolean) RETURNS void LANGUAGE sql AS $$SELECT$$;
 CREATE FUNCTION chat_private.is_restricted(k text,u uuid,g uuid,r uuid) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM public.restrictions WHERE user_id=u AND kind=k)$$;
 CREATE FUNCTION chat_private.can_read_room(r uuid,u uuid) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM public.chat_rooms WHERE id=r AND visibility='public' AND archived_at IS NULL) AND NOT chat_private.is_restricted('ban',u,null,r)$$;
 CREATE FUNCTION chat_join_room(u uuid,r uuid,p text) RETURNS text LANGUAGE plpgsql AS $$BEGIN IF NOT chat_private.can_read_room(r,u) THEN RAISE EXCEPTION 'forbidden';END IF;INSERT INTO public.chat_room_members VALUES(r,u) ON CONFLICT DO NOTHING;RETURN 'joined';END$$;
 CREATE FUNCTION chat_heartbeat(u uuid,g uuid,r uuid,s text) RETURNS void LANGUAGE plpgsql AS $$BEGIN INSERT INTO public.chat_user_presence VALUES('u:'||u,u,r,s,now()) ON CONFLICT(presence_key) DO UPDATE SET room_id=r,last_seen_at=now();END$$;
 CREATE FUNCTION chat_assert_messaging_permission(k text,u uuid,d boolean) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF EXISTS(SELECT 1 FROM public.restrictions WHERE user_id=u) THEN RAISE EXCEPTION 'restricted';END IF;END$$;
 CREATE FUNCTION chat_send_message(r uuid,c uuid,u uuid,g uuid,client uuid,b text,reply uuid,att jsonb) RETURNS chat_messages LANGUAGE plpgsql AS $$DECLARE m public.chat_messages;BEGIN IF NOT chat_private.can_read_room(r,u) OR chat_private.is_restricted('mute',u,g,r) THEN RAISE EXCEPTION 'restricted';END IF;INSERT INTO public.chat_messages(room_id,sender_user_id,body,client_message_id)VALUES(r,u,b,client) RETURNING * INTO m;RETURN m;END$$;`);
  await db.exec(readFileSync("docs/ai-chatroom/AI_ROOM_PREPARED.sql", "utf8"));
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ADMIN]);
  // Isolated fixture accounts only; production Auth provisioning is never called by tests.
  await db.exec(
    `INSERT INTO profiles SELECT id,data->>'name'||' · AI',data->>'bio',data->>'gender' FROM ai_room_private.profiles;INSERT INTO auth.users SELECT id,jsonb_build_object('ai_room_profile',id),now()+interval '100 years' FROM ai_room_private.profiles;`,
  );
  for (const p of await query<{ id: string }>("select id from ai_room_private.profiles"))
    await db.query("select ai_room_bind($1,$1)", [p.id]);
});
afterAll(async () => {
  await db.close();
});
describe.sequential("isolated canonical room contracts", () => {
  it("seeds exactly 50 with gender distribution and starts disabled", async () => {
    expect(
      (await query<{ n: number }>("select count(*)::int n from ai_room_private.profiles"))[0]!.n,
    ).toBe(50);
    expect(
      await query(
        "select data->>'gender' gender,count(*)::int n from ai_room_private.profiles group by 1 order by 1",
      ),
    ).toEqual([
      { gender: "female", n: 20 },
      { gender: "male", n: 30 },
    ]);
    expect(await claim()).toBeNull();
  });
  it("denies non-admin settings and private rooms", async () => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [HUMAN]);
    await expect(cmd({ action: "pause" })).rejects.toThrow("ai_room_admin_required");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ADMIN]);
    await expect(
      cmd({ action: "room", roomId: PRIVATE, enabled: true, disclosure: true }),
    ).rejects.toThrow("ai_room_public_disclosed_only");
  });
  it("requires real prices and caps online at 30 in SQL", async () => {
    await expect(
      cmd({ action: "settings", settings: { ...defaultRoomSettings, enabled: true } }),
    ).rejects.toThrow("ai_room_prices_required");
    await expect(
      cmd({ action: "settings", settings: { ...defaultRoomSettings, maxOnline: 31 } }),
    ).rejects.toThrow("ai_room_invalid_settings");
    await cmd({ action: "room", roomId: ROOM, enabled: true, disclosure: true });
    await enable();
    await db.exec("select ai_room_maintain()");
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.profiles where online_until>now()",
        )
      )[0]!.n,
    ).toBe(30);
  });
  it("has one canonical presence row per AI and varied expiry", async () => {
    expect(
      (await query<{ n: number }>("select count(*)::int n from chat_user_presence"))[0]!.n,
    ).toBe(30);
    expect(
      (
        await query<{ n: number }>(
          "select count(distinct online_until)::int n from ai_room_private.profiles",
        )
      )[0]!.n,
    ).toBeGreaterThan(1);
    await db.exec("select ai_room_maintain()");
    expect(
      (await query<{ n: number }>("select count(*)::int n from chat_user_presence"))[0]!.n,
    ).toBe(30);
  });
  it("creates only one welcome for repeated heartbeats", async () => {
    await db.query("select chat_heartbeat($1,null,$2,'online')", [HUMAN, ROOM]);
    await db.query("select chat_heartbeat($1,null,$2,'online')", [HUMAN, ROOM]);
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.events where kind='welcome'",
        )
      )[0]!.n,
    ).toBe(1);
    await db.exec("update ai_room_private.events set status='cancelled'");
  });
  it("claims one responder, sends through canonical messages and prevents AI loops", async () => {
    await human();
    const c = (await claim())!;
    expect(c).not.toBeNull();
    expect(await claim()).toBeNull();
    await finish(String(c["id"]));
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.events where status='pending'",
        )
      )[0]!.n,
    ).toBe(0);
    expect(
      (
        await query<{ status: string }>("select status from ai_room_private.runs where id=$1", [
          c["id"],
        ])
      )[0]!.status,
    ).toBe("completed");
    await finish(String(c["id"]));
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from chat_messages where client_message_id=$1",
          [c["id"]],
        )
      )[0]!.n,
    ).toBe(1);
  });
  it("records separate queue, generation and completed canonical delivery timing", async () => {
    const row = (
      await query<{
        queue_delay_ms: number;
        provider_generation_ms: number;
        delivery_ms: number;
        latency: number;
      }>(
        "select queue_delay_ms,provider_generation_ms,delivery_ms,latency from ai_room_private.runs where status='completed' limit 1",
      )
    )[0]!;
    expect(row.queue_delay_ms).toBeGreaterThanOrEqual(0);
    expect(row.provider_generation_ms).toBe(37);
    expect(row.delivery_ms).toBeGreaterThanOrEqual(0);
    expect(row.latency).toBeGreaterThanOrEqual(row.queue_delay_ms);
    expect(row.latency).toBeGreaterThanOrEqual(row.delivery_ms);
  });
  it("blocks cooldown and respects canonical mute before delivery", async () => {
    await human();
    expect(await claim()).toBeNull();
    await db.exec(
      "update ai_room_private.rooms set last_reply_at='epoch';update ai_room_private.runs set created_at=now()-interval '2 minutes'",
    );
    const c = (await claim())!;
    const p = c["profile"] as { id: string };
    await db.query("insert into restrictions values($1,'mute')", [p.id]);
    await finish(String(c["id"]));
    expect(
      (
        await query<{ status: string }>("select status from ai_room_private.runs where id=$1", [
          c["id"],
        ])
      )[0]!.status,
    ).toBe("failed");
    await db.exec("delete from restrictions");
  });
  it("keeps ambiguous provider cost reserved and rejects missing usage", async () => {
    await db.exec("update ai_room_private.runs set created_at=now()-interval '2 minutes'");
    await human();
    const c = (await claim())!;
    await expect(db.query("select ai_room_finish($1,'{}',null,false)", [c["id"]])).rejects.toThrow(
      "ai_room_usage_required",
    );
    for (const timing of [-1, 1.5, 120001, "37"]) {
      await expect(
        db.query("select ai_room_finish($1,$2::jsonb,null,false)", [
          c["id"],
          JSON.stringify({
            text: "Hello!",
            inputTokens: 100,
            outputTokens: 20,
            providerGenerationMs: timing,
          }),
        ]),
      ).rejects.toThrow("ai_room_invalid_timing");
    }
    await db.query("select ai_room_finish($1,'{}','timeout',true)", [c["id"]]);
    const r = (
      await query<{ status: string; reserved: number }>(
        "select status,reserved::int reserved from ai_room_private.runs where id=$1",
        [c["id"]],
      )
    )[0]!;
    expect(r.status).toBe("unknown");
    expect(r.reserved).toBeGreaterThan(0);
  });
  it("enforces daily budgets before any provider claim", async () => {
    await db.exec(
      "update ai_room_private.settings set data=data||'{\"dailyBudget\":1}';update ai_room_private.runs set created_at=now()-interval '2 minutes'",
    );
    await human();
    expect(await claim()).toBeNull();
    await db.exec("update ai_room_private.settings set data=data||'{\"dailyBudget\":1000000}'");
  });
  it("pauses immediately, removes AI presence and cancels in-flight delivery", async () => {
    const c = (await claim())!;
    await cmd({ action: "pause" });
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from chat_user_presence where user_id<>$1",
          [HUMAN],
        )
      )[0]!.n,
    ).toBe(0);
    await finish(String(c["id"]));
    expect(
      (
        await query<{ status: string }>("select status from ai_room_private.runs where id=$1", [
          c["id"],
        ])
      )[0]!.status,
    ).toBe("cancelled");
    expect(await claim()).toBeNull();
  });
  it("enforces lowered cap immediately and rotates expired leases", async () => {
    await enable();
    await db.exec(
      "update ai_room_private.profiles set offline_until='epoch';select ai_room_maintain()",
    );
    const cfg = (
      await query<{ data: typeof defaultRoomSettings }>("select data from ai_room_private.settings")
    )[0]!.data;
    await cmd({ action: "settings", settings: { ...cfg, maxOnline: 7 } });
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.profiles where online_until>now()",
        )
      )[0]!.n,
    ).toBe(7);
    const expired = await query<{ id: string }>(
      "select id from ai_room_private.profiles where online_until>now()",
    );
    await db.exec(
      "update ai_room_private.profiles set online_until=now()-interval '1 second' where online_until is not null;select ai_room_maintain()",
    );
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.profiles where online_until>now()",
        )
      )[0]!.n,
    ).toBe(7);
    for (const p of expired)
      expect(
        (
          await query<{ online_until: string | null }>(
            "select online_until from ai_room_private.profiles where id=$1",
            [p.id],
          )
        )[0]!.online_until,
      ).toBeNull();
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.profiles where online_until is null",
        )
      )[0]!.n,
    ).toBe(43);
  });
  it("locks the 20/30 distribution and rejects malformed profile values", async () => {
    const p = (
      await query<{ data: Record<string, unknown> }>(
        "select data from ai_room_private.profiles limit 1",
      )
    )[0]!.data;
    await expect(
      cmd({
        action: "profile",
        profile: { ...p, gender: p["gender"] === "female" ? "male" : "female" },
      }),
    ).rejects.toThrow("ai_room_gender_distribution_locked");
    await expect(cmd({ action: "profile", profile: { ...p, name: 123 } })).rejects.toThrow(
      "ai_room_invalid_profile",
    );
  });
  it("excludes private conversations and disabled rooms at the event boundary", async () => {
    const before = (
      await query<{ n: number }>("select count(*)::int n from ai_room_private.events")
    )[0]!.n;
    await db.query(
      "insert into chat_messages(conversation_id,sender_user_id,body) values($1,$2,'private question?')",
      [PRIVATE, HUMAN],
    );
    await cmd({ action: "room", roomId: ROOM, enabled: false, disclosure: true });
    await human();
    expect(
      (await query<{ n: number }>("select count(*)::int n from ai_room_private.events"))[0]!.n,
    ).toBe(before);
  });
  it("blocks monthly quotas and per-room limits", async () => {
    await cmd({ action: "room", roomId: ROOM, enabled: true, disclosure: true });
    await db.exec(
      "update ai_room_private.profiles set offline_until='epoch';select ai_room_maintain();update ai_room_private.events set status='cancelled';update ai_room_private.runs set created_at=now()-interval '2 minutes';update ai_room_private.rooms set last_reply_at='epoch'",
    );
    await human();
    await db.exec("update ai_room_private.settings set data=data||'{\"monthlyRequests\":1}'");
    expect(await claim()).toBeNull();
    await db.exec(
      'update ai_room_private.settings set data=data||\'{"monthlyRequests":3000,"monthlyBudget":1}\'',
    );
    expect(await claim()).toBeNull();
    await db.exec(
      'update ai_room_private.settings set data=data||\'{"monthlyBudget":10000000,"roomLimit":1}\';update ai_room_private.runs set created_at=now() where id=(select id from ai_room_private.runs limit 1)',
    );
    expect(await claim()).toBeNull();
  });
  it("enforces two global active claims across concurrent room events", async () => {
    await db.exec(
      "update ai_room_private.settings set data=data||'{\"roomLimit\":60,\"monthlyRequests\":3000}';update ai_room_private.runs set created_at=now()-interval '2 minutes';update ai_room_private.events set status='cancelled';update ai_room_private.rooms set last_reply_at='epoch'",
    );
    const roomB = "55555555-5555-4555-8555-555555555555",
      roomC = "66666666-6666-4666-8666-666666666666";
    await db.query(
      "insert into chat_rooms(id,name,visibility) values($1,'Second','public'),($2,'Third','public')",
      [roomB, roomC],
    );
    await cmd({ action: "room", roomId: roomB, enabled: true, disclosure: true });
    await cmd({ action: "room", roomId: roomC, enabled: true, disclosure: true });
    const bots = await query<{ id: string }>(
      "select id from ai_room_private.profiles where online_until>now() limit 2",
    );
    for (const [index, room] of [roomB, roomC].entries()) {
      await db.query("update ai_room_private.profiles set room_id=$1 where id=$2", [
        room,
        bots[index]!.id,
      ]);
      await db.query("insert into chat_room_members values($1,$2) on conflict do nothing", [
        room,
        bots[index]!.id,
      ]);
      await db.query(
        "insert into chat_messages(room_id,sender_user_id,body) values($1,$2,'Hello there?')",
        [room, HUMAN],
      );
    }
    await human();
    const a = await claim(),
      b = await claim();
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(await claim()).toBeNull();
    expect(
      (
        await query<{ n: number }>(
          "select count(*)::int n from ai_room_private.runs where status='running' and locked_until>now()",
        )
      )[0]!.n,
    ).toBe(2);
    for (const c of [a!, b!])
      await db.query("select ai_room_finish($1,'{}','quota',false)", [c["id"]]);
  });
  it("rejects repeated AI output and keeps provider usage charged", async () => {
    await db.exec(
      "update ai_room_private.settings set data=data||'{\"roomLimit\":60}';update ai_room_private.runs set created_at=now()-interval '2 minutes';update ai_room_private.rooms set last_reply_at='epoch';update ai_room_private.events set status='cancelled'",
    );
    await human();
    const c = (await claim())!;
    await finish(String(c["id"]));
    const run = (
      await query<{ status: string; error: string; cost: number }>(
        "select status,error,cost::int cost from ai_room_private.runs where id=$1",
        [c["id"]],
      )
    )[0]!;
    expect(run.status).toBe("failed");
    expect(run.error).toBe("duplicate_ai_reply");
    expect(run.cost).toBeGreaterThan(0);
  });
  it("protects audit history and all private browser/table grants", async () => {
    await expect(db.exec("delete from ai_room_private.audit")).rejects.toThrow(
      "ai_room_audit_immutable",
    );
    await expect(db.exec("truncate ai_room_private.audit")).rejects.toThrow(
      "ai_room_audit_immutable",
    );
    expect(
      (
        await query<{ ok: boolean }>(
          "select has_table_privilege('authenticated','ai_room_private.runs','SELECT') ok",
        )
      )[0]!.ok,
    ).toBe(false);
    expect(
      (
        await query<{ ok: boolean }>(
          "select has_function_privilege('authenticated','ai_room_claim()','EXECUTE') ok",
        )
      )[0]!.ok,
    ).toBe(false);
  });
  it("rolls back activity without deleting accounts or canonical messages", async () => {
    const before = (await query<{ n: number }>("select count(*)::int n from chat_messages"))[0]!.n;
    await db.exec("select set_config('ai_room.rollback_confirmed','disable-and-preserve',false)");
    await db.exec(readFileSync("docs/ai-chatroom/AI_ROOM_ROLLBACK.sql", "utf8"));
    expect((await query<{ n: number }>("select count(*)::int n from chat_messages"))[0]!.n).toBe(
      before,
    );
    expect(
      (await query<{ n: number }>("select count(*)::int n from ai_room_private.profiles"))[0]!.n,
    ).toBe(50);
  });
});
