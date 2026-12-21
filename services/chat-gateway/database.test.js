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
async function fixture() {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE SCHEMA chat_private;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.role',true),'authenticated') $$;
 CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,avatar_url text,gender text);
 CREATE TABLE chat_rooms(id uuid PRIMARY KEY);
 CREATE TABLE chat_messages(id uuid PRIMARY KEY,seq bigint,room_id uuid,conversation_id uuid,sender_user_id uuid,deleted_at timestamptz);
 CREATE TABLE chat_user_blocks(blocker_id uuid,blocked_id uuid);
 CREATE TABLE chat_read_pointers(user_id uuid,room_id uuid,conversation_id uuid,last_read_seq bigint);
 CREATE FUNCTION chat_private.can_read_room(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ('${a}'::uuid,'${b}'::uuid) $$;
 CREATE FUNCTION chat_private.is_conversation_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2 IN ('${a}'::uuid,'${b}'::uuid) $$;
 INSERT INTO profiles VALUES('${a}','A',null,null),('${b}','B',null,null),('${c}','C',null,null);
 INSERT INTO chat_rooms VALUES('${room}');
 INSERT INTO chat_messages VALUES('${message}',1,null,'${dm}','${a}',null);`);
  await db.exec(
    await readFile(
      new URL("../../docs/websocket/sql/20261221_delivery_presence.sql", import.meta.url),
      "utf8",
    ),
  );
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
