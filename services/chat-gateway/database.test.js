import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { createDeliveryAdapter } from "./delivery.js";
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  c = "33333333-3333-4333-8333-333333333333",
  room = "44444444-4444-4444-8444-444444444444",
  message = "55555555-5555-4555-8555-555555555555",
  dm = "66666666-6666-4666-8666-666666666666";
const MIGRATION = new URL("../../docs/websocket/sql/20261221_delivery_presence.sql", import.meta.url);
const ROLLBACK = new URL(
  "../../docs/websocket/sql/20261221_delivery_presence_rollback.sql",
  import.meta.url,
);
const TABLES = ["chat_device_receipts", "chat_device_presence", "chat_device_settings"];
async function fixture({ activate = true } = {}) {
  const db = new PGlite();
  // Worst-case hosted defaults: every new table and function is handed to all API roles.
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
 CREATE SCHEMA auth; CREATE SCHEMA chat_private; GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.role',true),'authenticated') $$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,avatar_url text,gender text);
 CREATE TABLE chat_rooms(id uuid PRIMARY KEY);
 CREATE TABLE chat_messages(id uuid PRIMARY KEY,seq bigint,room_id uuid,conversation_id uuid,sender_user_id uuid,deleted_at timestamptz);
 CREATE TABLE chat_user_blocks(blocker_id uuid,blocked_id uuid);
 CREATE TABLE chat_read_pointers(user_id uuid,room_id uuid,conversation_id uuid,last_read_seq bigint);
 CREATE FUNCTION chat_private.can_read_room(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ('${a}'::uuid,'${b}'::uuid) $$;
 CREATE FUNCTION chat_private.is_conversation_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ('${a}'::uuid,'${b}'::uuid) $$;
 CREATE FUNCTION chat_send_message(uuid,uuid,uuid,uuid,uuid,text,uuid,jsonb) RETURNS void LANGUAGE sql AS $$ SELECT $$;
 CREATE FUNCTION chat_list_messages(uuid,uuid,uuid,uuid,bigint,bigint,integer) RETURNS void LANGUAGE sql AS $$ SELECT $$;
 CREATE FUNCTION chat_mark_read(uuid,uuid,uuid,bigint) RETURNS void LANGUAGE sql AS $$ SELECT $$;
 CREATE FUNCTION chat_can_send_typing(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 INSERT INTO profiles VALUES('${a}','A',null,null),('${b}','B',null,null),('${c}','C',null,null);
 INSERT INTO chat_rooms VALUES('${room}');
 INSERT INTO chat_messages VALUES('${message}',1,null,'${dm}','${a}',null);`);
  await db.exec(await readFile(MIGRATION, "utf8"));
  // Activation is a separate, explicit owner action; the migration leaves it OFF.
  if (activate) await db.exec(`UPDATE public.chat_device_settings SET enabled=true WHERE id`);
  const client = (user) => ({
    rpc: async (name, args) => {
      try {
        await db.query(`SELECT set_config('test.uid',$1,false)`, [user]);
        const entries = Object.entries(args);
        const q = await db.query(
          `SELECT * FROM public.${name}(${entries.map(([key], i) => `${key} => $${i + 1}`).join(",")})`,
          entries.map(([, v]) => v),
        );
        return { data: q.rows, error: null };
      } catch (e) {
        return { error: { message: e.message } };
      }
    },
  });
  return { db, client };
}
test("real PostgreSQL adapter: idempotent receipt, unauthorized rejection, multi-device and durable recovery", async () => {
  const { db, client } = await fixture();
  try {
    const B = createDeliveryAdapter(client(b), room),
      B2 = createDeliveryAdapter(client(b), dm),
      A = createDeliveryAdapter(client(a), room),
      C = createDeliveryAdapter(client(c), room);
    await B.received([message]);
    await B.received([message]);
    await B2.received([message]);
    await assert.rejects(() => A.received([message]));
    await assert.rejects(() => C.received([message]));
    const state = await A.state({ roomId: null, conversationId: dm }, [message]);
    assert.equal(Number(state[0].recipient_count), 1);
    assert.equal(Number(state[0].device_count), 2);
    const restarted = createDeliveryAdapter(client(a), message);
    assert.equal(
      Number(
        (await restarted.state({ roomId: null, conversationId: dm }, [message]))[0].device_count,
      ),
      2,
    );
    await db.exec(`INSERT INTO chat_read_pointers VALUES('${b}',null,'${dm}',1)`);
    assert.equal(
      Number((await A.state({ roomId: null, conversationId: dm }, [message]))[0].read_count),
      1,
    );
    await db.exec(`INSERT INTO chat_user_blocks VALUES('${a}','${b}')`);
    assert.equal(
      Number((await A.state({ roomId: null, conversationId: dm }, [message]))[0].recipient_count),
      0,
    );
    await assert.rejects(() => B.received([message]));
  } finally {
    await db.close();
  }
});
test("real PostgreSQL leases: mixed transports, cross-room expiry, explicit/final leave, RLS grants", async () => {
  const { db, client } = await fixture();
  try {
    const A = createDeliveryAdapter(client(a), message),
      A2 = createDeliveryAdapter(client(a), dm);
    await A.lease({ roomId: room });
    await A2.lease(null);
    const list = () => client(b).rpc("chat_list_device_presence", { _room_id: room, _user_id: b });
    assert.equal((await list()).data.length, 1);
    await client(a).rpc("chat_device_lease", {
      _device_id: dm,
      _room_id: room,
      _transport: "supabase",
      _active: true,
    });
    await A.lease(null, false);
    assert.equal((await list()).data.length, 1);
    await A2.lease(null, false);
    assert.equal((await list()).data.length, 0);
    await A.lease({ roomId: room });
    await db.exec(`UPDATE chat_device_presence SET expires_at=now()-interval '1 second'`);
    assert.equal((await list()).data.length, 0);
    const q = await db.query(
      `SELECT has_table_privilege('authenticated','chat_device_receipts','INSERT') AS writable, relrowsecurity FROM pg_class WHERE oid='chat_device_receipts'::regclass`,
    );
    assert.equal(q.rows[0].writable, false);
    assert.equal(q.rows[0].relrowsecurity, true);
  } finally {
    await db.close();
  }
});

const TABLE_PRIVILEGES = [
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
  "TRUNCATE",
  "REFERENCES",
  "TRIGGER",
  "MAINTAIN",
];
const FUNCTIONS = {
  "chat_device_touch()": [],
  "chat_device_enabled()": ["service_role"],
  "chat_device_received(uuid[],uuid)": ["authenticated"],
  "chat_delivery_state(uuid,uuid,uuid[])": ["authenticated"],
  "chat_device_lease(uuid,uuid,text,boolean)": ["authenticated"],
  "chat_list_device_presence(uuid,uuid)": ["authenticated", "service_role"],
  "chat_gateway_dependencies()": ["service_role"],
};
async function asRole(db, role, sql) {
  await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query(sql);
  } finally {
    await db.exec(`RESET ROLE`);
  }
}
test("privilege matrix: no table privilege for anon/authenticated, minimum for service_role", async () => {
  const { db } = await fixture({ activate: false });
  try {
    const held = async (role, table) => {
      const out = [];
      for (const privilege of TABLE_PRIVILEGES) {
        const q = await db.query(`SELECT has_table_privilege($1,$2,$3) AS ok`, [
          role,
          `public.${table}`,
          privilege,
        ]);
        if (q.rows[0].ok) out.push(privilege);
      }
      return out;
    };
    for (const table of TABLES) {
      assert.deepEqual(await held("anon", table), [], `anon on ${table}`);
      assert.deepEqual(await held("authenticated", table), [], `authenticated on ${table}`);
      const rls = await db.query(
        `SELECT relrowsecurity, (SELECT count(*) FROM pg_policy WHERE polrelid=c.oid) AS policies FROM pg_class c WHERE oid=$1::regclass`,
        [`public.${table}`],
      );
      assert.equal(rls.rows[0].relrowsecurity, true);
      assert.equal(Number(rls.rows[0].policies), 0);
    }
    const dml = ["SELECT", "INSERT", "UPDATE", "DELETE"];
    assert.deepEqual(await held("service_role", "chat_device_receipts"), dml);
    assert.deepEqual(await held("service_role", "chat_device_presence"), dml);
    assert.deepEqual(await held("service_role", "chat_device_settings"), ["SELECT"]);
    for (const [signature, allowed] of Object.entries(FUNCTIONS)) {
      for (const role of ["anon", "authenticated", "service_role"]) {
        const q = await db.query(`SELECT has_function_privilege($1,$2,'EXECUTE') AS ok`, [
          role,
          `public.${signature}`,
        ]);
        assert.equal(q.rows[0].ok, allowed.includes(role), `${role} on ${signature}`);
      }
      const def = await db.query(
        `SELECT prosecdef, proconfig FROM pg_proc WHERE oid=$1::regprocedure`,
        [`public.${signature}`],
      );
      assert.deepEqual(def.rows[0].proconfig, ["search_path=public, pg_temp"]);
      assert.equal(def.rows[0].prosecdef, signature !== "chat_device_touch()");
    }
  } finally {
    await db.close();
  }
});
test("privilege boundary: direct table operations are refused, also with activation ON", async () => {
  const { db, client } = await fixture();
  try {
    await createDeliveryAdapter(client(b), room).received([message]);
    await createDeliveryAdapter(client(a), room).lease({ roomId: room });
    const attempts = (table) => [
      `SELECT * FROM public.${table}`,
      `DELETE FROM public.${table}`,
      `TRUNCATE public.${table}`,
      `CREATE TRIGGER x BEFORE INSERT ON public.${table} FOR EACH ROW EXECUTE FUNCTION public.chat_device_touch()`,
    ];
    const writes = [
      `INSERT INTO public.chat_device_receipts(message_id,user_id,device_id) VALUES('${message}','${c}','${room}')`,
      `INSERT INTO public.chat_device_presence(user_id,device_id,transport,expires_at) VALUES('${c}','${room}','supabase',now()+interval '1 hour')`,
      `UPDATE public.chat_device_presence SET expires_at=now()+interval '1 year'`,
      `UPDATE public.chat_device_settings SET enabled=true`,
      `INSERT INTO public.chat_device_settings(id,enabled) VALUES(true,true)`,
      `CREATE TABLE public.x(message_id uuid REFERENCES public.chat_device_receipts(message_id))`,
    ];
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [...TABLES.flatMap(attempts), ...writes])
        await assert.rejects(() => asRole(db, role, sql), /permission denied/, `${role}: ${sql}`);
      for (const signature of ["chat_device_enabled()", "chat_gateway_dependencies()"])
        await assert.rejects(
          () => asRole(db, role, `SELECT public.${signature}`),
          /permission denied/,
        );
    }
    // The service key can read the switch and maintain rows, but cannot flip the switch.
    for (const sql of [
      `UPDATE public.chat_device_settings SET enabled=false`,
      `DELETE FROM public.chat_device_settings`,
      `TRUNCATE public.chat_device_receipts`,
      `TRUNCATE public.chat_device_presence`,
    ])
      await assert.rejects(() => asRole(db, "service_role", sql), /permission denied/, sql);
    assert.equal(
      (await asRole(db, "service_role", `SELECT enabled FROM public.chat_device_settings`)).rows[0]
        .enabled,
      true,
    );
    // A signed-in member reaches rows only through the bounded functions, as themselves.
    await db.query(`SELECT set_config('test.uid',$1,false)`, [c]);
    await assert.rejects(
      () =>
        asRole(
          db,
          "authenticated",
          `SELECT public.chat_device_received(ARRAY['${message}']::uuid[],'${room}')`,
        ),
      /forbidden/,
    );
    await assert.rejects(
      () =>
        asRole(
          db,
          "authenticated",
          `SELECT * FROM public.chat_list_device_presence('${room}','${a}')`,
        ),
      /forbidden/,
    );
    await db.query(`SELECT set_config('test.uid','',false)`);
    await assert.rejects(
      () =>
        asRole(
          db,
          "anon",
          `SELECT public.chat_device_lease('${room}'::uuid,NULL::uuid,'supabase',true)`,
        ),
      /permission denied/,
    );
    const rows = await db.query(
      `SELECT (SELECT count(*) FROM chat_device_receipts) AS r,(SELECT count(*) FROM chat_device_presence) AS p`,
    );
    assert.deepEqual([Number(rows.rows[0].r), Number(rows.rows[0].p)], [1, 1]);
  } finally {
    await db.close();
  }
});
test("activation OFF after migration: nothing is written, readiness false, cached clients unaffected", async () => {
  const { db, client } = await fixture({ activate: false });
  try {
    const count = async (table) =>
      Number((await db.query(`SELECT count(*) AS n FROM public.${table}`)).rows[0].n);
    const ready = async () =>
      (await asRole(db, "service_role", `SELECT public.chat_gateway_dependencies() AS ok`)).rows[0]
        .ok;
    assert.equal(
      (await db.query(`SELECT enabled FROM chat_device_settings`)).rows[0].enabled,
      false,
    );
    assert.equal(await ready(), false);
    // A cached browser tab from an earlier build: same call, as the authenticated role.
    await db.query(`SELECT set_config('test.uid',$1,false)`, [a]);
    for (const active of [true, true, false])
      await asRole(
        db,
        "authenticated",
        `SELECT public.chat_device_lease('${dm}'::uuid,'${room}'::uuid,'supabase',${active})`,
      );
    assert.equal(await count("chat_device_presence"), 0);
    // The gateway adapter and an earlier server build get an error, never an empty list.
    const listed = await client(b).rpc("chat_list_device_presence", {
      _room_id: room,
      _user_id: b,
    });
    assert.match(listed.error.message, /device_presence_inactive/);
    const B = createDeliveryAdapter(client(b), room),
      A = createDeliveryAdapter(client(a), room);
    await assert.rejects(() => B.received([message]));
    await assert.rejects(() => A.state({ roomId: null, conversationId: dm }, [message]));
    await A.lease({ roomId: room });
    assert.equal(await count("chat_device_receipts"), 0);
    assert.equal(await count("chat_device_presence"), 0);
    // Authorization still precedes the switch: no state leaks to outsiders.
    const outsider = await client(c).rpc("chat_list_device_presence", {
      _room_id: room,
      _user_id: c,
    });
    assert.match(outsider.error.message, /forbidden/);
    // Explicit owner activation, then explicit deactivation.
    await db.exec(`UPDATE public.chat_device_settings SET enabled=true WHERE id`);
    assert.equal(await ready(), true);
    await A.lease({ roomId: room });
    await B.received([message]);
    assert.equal(await count("chat_device_presence"), 1);
    assert.equal(await count("chat_device_receipts"), 1);
    await db.exec(`UPDATE public.chat_device_settings SET enabled=false WHERE id`);
    assert.equal(await ready(), false);
    assert.match(
      (await client(b).rpc("chat_list_device_presence", { _room_id: room, _user_id: b })).error
        .message,
      /device_presence_inactive/,
    );
    await A.lease(null, false);
    assert.equal(await count("chat_device_presence"), 0);
    assert.equal(await count("chat_device_receipts"), 1);
  } finally {
    await db.close();
  }
});
test("readiness is false when a table privilege is widened", async () => {
  const { db } = await fixture();
  try {
    const ready = async () =>
      (await db.query(`SELECT public.chat_gateway_dependencies() AS ok`)).rows[0].ok;
    assert.equal(await ready(), true);
    await db.exec(`GRANT TRUNCATE ON public.chat_device_presence TO authenticated`);
    assert.equal(await ready(), false);
    await db.exec(`REVOKE TRUNCATE ON public.chat_device_presence FROM authenticated`);
    await db.exec(`GRANT UPDATE ON public.chat_device_settings TO service_role`);
    assert.equal(await ready(), false);
  } finally {
    await db.close();
  }
});
test("rollback: guarded, transactional, removes only the new objects, re-applicable", async () => {
  const { db, client } = await fixture();
  try {
    const rollback = await readFile(ROLLBACK, "utf8");
    await createDeliveryAdapter(client(b), room).received([message]);
    await createDeliveryAdapter(client(a), room).lease({ roomId: room });
    const originals = async () =>
      (
        await db.query(
          `SELECT (SELECT count(*) FROM profiles) AS p,(SELECT count(*) FROM chat_rooms) AS r,(SELECT count(*) FROM chat_messages) AS m`,
        )
      ).rows[0];
    const before = await originals();
    const created = async () =>
      Number(
        (
          await db.query(
            `SELECT (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname LIKE 'chat\_device\_%')
              + (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE 'chat\_device\_%' OR p.proname IN ('chat_delivery_state','chat_list_device_presence','chat_gateway_dependencies')))
              + (SELECT count(*) FROM pg_trigger WHERE tgname IN ('chat_settings_touch','chat_receipts_touch','chat_presence_touch')) AS n`,
          )
        ).rows[0].n,
      );
    const all = await created();
    assert.equal(all, 3 + 6 + 7 + 3); // 3 tables, 6 indexes (3 primary keys), 7 functions, 3 triggers
    // 1. No confirmation: refused, nothing removed.
    await assert.rejects(() => db.exec(rollback), /export the receipts first/);
    await db.exec(`ROLLBACK`);
    assert.equal(await created(), all);
    // 2. Confirmed but switch still ON: refused, nothing removed.
    await db.exec(`SET chat_device.rollback_confirmed = 'receipts-exported'`);
    await assert.rejects(() => db.exec(rollback), /activation switch is ON/);
    await db.exec(`ROLLBACK`);
    assert.equal(await created(), all);
    // 3. Export, switch OFF, confirm: everything new is gone, originals untouched.
    const exported = await db.query(
      `SELECT message_id,user_id,device_id,received_at,created_at,updated_at FROM public.chat_device_receipts ORDER BY created_at,message_id,user_id,device_id`,
    );
    assert.equal(exported.rows.length, 1);
    await db.exec(`UPDATE public.chat_device_settings SET enabled=false WHERE id`);
    await db.exec(rollback);
    assert.equal(await created(), 0);
    assert.deepEqual(await originals(), before);
    const guard = await db.query(`SELECT current_setting('chat_device.rollback_confirmed',true) AS v`);
    assert.notEqual(guard.rows[0].v, "receipts-exported");
    // Earlier clients still calling the removed function fail softly, like before the migration.
    assert.ok((await client(a).rpc("chat_device_lease", { _device_id: dm, _room_id: room, _transport: "supabase", _active: true })).error);
    // 4. The migration applies again on the rolled-back target and starts OFF.
    await db.exec(await readFile(MIGRATION, "utf8"));
    assert.equal(await created(), all);
    assert.equal(
      (await db.query(`SELECT enabled FROM chat_device_settings`)).rows[0].enabled,
      false,
    );
    // 5. A second rollback on an already clean target is harmless.
    await db.exec(`SET chat_device.rollback_confirmed = 'receipts-exported'`);
    await db.exec(rollback);
    await db.exec(`SET chat_device.rollback_confirmed = 'receipts-exported'`);
    await db.exec(rollback);
    assert.equal(await created(), 0);
    assert.deepEqual(await originals(), before);
  } finally {
    await db.close();
  }
});
