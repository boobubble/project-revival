import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { WebSocket } from "ws";
import { createChatGateway } from "./server-secure.js";
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  U = "33333333-3333-4333-8333-333333333333",
  V = "66666666-6666-4666-8666-666666666666",
  R = "44444444-4444-4444-8444-444444444444",
  D = "55555555-5555-4555-8555-555555555555";
const secret = "isolated-test-guest-ticket-secret-32",
  origin = "https://fixture.yaarzo.test",
  target = { roomId: R, conversationId: null };
function ticket(id, nonce = randomUUID(), exp = Math.floor(Date.now() / 1000) + 30) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: id,
      jti: nonce,
      iat: Math.floor(Date.now() / 1000),
      exp,
      aud: "yaarzo-chat-gateway",
      iss: "yaarzo-app",
      typ: "guest",
    }),
  ).toString("base64url");
  return `v1.${payload}.${createHmac("sha256", secret).update(`v1.${payload}`).digest("base64url")}`;
}
async function fixture() {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE SCHEMA chat_private;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$SELECT current_setting('test.role',true)$$;
 SELECT set_config('test.role','service_role',false);
 CREATE TABLE chat_device_settings(enabled boolean);INSERT INTO chat_device_settings VALUES(true);
 CREATE FUNCTION chat_device_enabled() RETURNS boolean LANGUAGE sql AS $$SELECT enabled FROM chat_device_settings$$;
 CREATE TABLE chat_guest_sessions(id uuid PRIMARY KEY,expires_at timestamptz,revoked_at timestamptz);
 CREATE TABLE chat_rooms(id uuid PRIMARY KEY);INSERT INTO chat_rooms VALUES('${R}');
 CREATE TABLE chat_conversation_members(conversation_id uuid,user_id uuid);INSERT INTO chat_conversation_members VALUES('${D}','${U}');
 CREATE TABLE chat_messaging_permissions(target_type text,target_id uuid,lobby_allowed boolean,dm_allowed boolean,PRIMARY KEY(target_type,target_id));
 CREATE TABLE chat_guest_conversation_members(conversation_id uuid,guest_session_id uuid,last_read_seq bigint DEFAULT 0);
 INSERT INTO chat_guest_sessions VALUES('${A}',now()+interval '1 hour',NULL),('${B}',now()+interval '1 hour',NULL);
 INSERT INTO chat_guest_conversation_members VALUES('${D}','${A}',0),('${D}','${B}',0);
 CREATE TABLE chat_device_receipts(message_id uuid,user_id uuid,device_id uuid);CREATE TABLE chat_read_pointers(user_id uuid,room_id uuid,conversation_id uuid,last_read_seq bigint);CREATE TABLE chat_user_blocks(blocker_id uuid,blocked_id uuid);
 CREATE TABLE chat_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),seq bigint GENERATED ALWAYS AS IDENTITY,room_id uuid,conversation_id uuid,sender_user_id uuid,sender_guest_id uuid,client_message_id uuid UNIQUE,body text,sender_name text DEFAULT 'Fixture',kind text DEFAULT 'text',created_at timestamptz DEFAULT now());
 CREATE FUNCTION chat_private.guest_can_read_room(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT $1='${R}' AND EXISTS(SELECT 1 FROM chat_guest_sessions WHERE id=$2 AND revoked_at IS NULL AND expires_at>now())$$;
 CREATE FUNCTION chat_private.guest_is_conversation_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM chat_guest_conversation_members WHERE conversation_id=$1 AND guest_session_id=$2)$$;
 CREATE FUNCTION chat_list_messages(_room_id uuid,_conversation_id uuid,_user_id uuid,_guest_id uuid,_before_seq bigint,_after_seq bigint,_limit integer) RETURNS SETOF chat_messages LANGUAGE plpgsql AS $$BEGIN
 IF (_user_id IS NOT NULL AND _user_id NOT IN ('${U}','${V}')) OR (_guest_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM chat_guest_sessions WHERE id=_guest_id AND revoked_at IS NULL AND expires_at>now())) OR (_room_id IS NOT NULL AND _room_id<>'${R}') OR (_conversation_id IS NOT NULL AND _conversation_id<>'${D}') OR (_conversation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM chat_conversation_members WHERE conversation_id=_conversation_id AND user_id=_user_id) AND NOT EXISTS(SELECT 1 FROM chat_guest_conversation_members WHERE conversation_id=_conversation_id AND guest_session_id=_guest_id)) THEN RAISE EXCEPTION 'forbidden';END IF;
 RETURN QUERY SELECT * FROM chat_messages m WHERE m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id AND (_after_seq IS NULL OR m.seq>_after_seq) ORDER BY seq LIMIT _limit; END$$;
 CREATE FUNCTION chat_send_message(_room_id uuid,_conversation_id uuid,_user_id uuid,_guest_id uuid,_client_message_id uuid,_body text,_reply_to_id uuid,_attachments jsonb) RETURNS chat_messages LANGUAGE plpgsql AS $$DECLARE m chat_messages; BEGIN
 PERFORM chat_list_messages(_room_id,_conversation_id,_user_id,_guest_id,NULL,NULL,1);
 PERFORM chat_assert_messaging_permission(CASE WHEN _user_id IS NOT NULL THEN 'user' ELSE 'guest' END,coalesce(_user_id,_guest_id),_conversation_id IS NOT NULL);
 INSERT INTO chat_messages(room_id,conversation_id,sender_user_id,sender_guest_id,client_message_id,body) VALUES(_room_id,_conversation_id,_user_id,_guest_id,_client_message_id,_body) ON CONFLICT(client_message_id) DO NOTHING;
 SELECT * INTO m FROM chat_messages WHERE client_message_id=_client_message_id;RETURN m; END$$;`);
  const source = await readFile(
    new URL("../../docs/platform-audit/messaging-permission-contract.sql", import.meta.url),
    "utf8",
  );
  await db.exec(source);
  await db.exec(
    await readFile(new URL("../../docs/platform-audit/guest-gateway.sql", import.meta.url), "utf8"),
  );
  await db.exec(
    await readFile(
      new URL("../../docs/platform-audit/guest-mixed-state.sql", import.meta.url),
      "utf8",
    ),
  );
  const admin = {
    rpc: async (name, args = {}) => {
      try {
        if (name === "chat_list_device_presence") return { data: [{ user_id: U }], error: null };
        const entries = Object.entries(args);
        const result = await db.query(
          `SELECT * FROM public.${name}(${entries.map(([k], i) => `${k}=>$${i + 1}`).join(",")})`,
          entries.map(([, v]) => v),
        );
        return {
          data:
            name === "chat_guest_gateway_session"
              ? (result.rows[0]?.chat_guest_gateway_session?.toISOString?.() ??
                result.rows[0]?.chat_guest_gateway_session)
              : name === "chat_send_message"
                ? result.rows[0]
                : result.rows,
          error: null,
        };
      } catch (e) {
        return { data: null, error: { message: e.message } };
      }
    },
    from: (table) => {
      let ids = null;
      const q = {
        select: () => q,
        eq: () => q,
        in: (_, v) => {
          ids = v;
          return q;
        },
        or: () => q,
        limit: async () => ({ data: [], error: null }),
        then: async (resolve) =>
          resolve({
            data:
              table === "chat_guest_conversation_members"
                ? [{ guest_session_id: A }, { guest_session_id: B }]
                : table === "chat_conversation_members"
                  ? (await db.query("SELECT user_id FROM chat_conversation_members")).rows
                  : table === "chat_messages"
                    ? (await db.query("SELECT * FROM chat_messages WHERE id=ANY($1)", [ids])).rows
                    : [],
            error: null,
          }),
      };
      return q;
    },
  };
  const options = {
    admin,
    verifyAccount: async (token) => ({
      userId: token === "fixture-second" ? V : U,
      expiresAt: Math.floor(Date.now() / 1000) + 300,
    }),
    makeUserClient: () => ({ rpc: async () => ({ data: true, error: null }) }),
    env: {
      PORT: "0",
      HOST: "127.0.0.1",
      SUPABASE_URL: "https://fixture.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "fixture",
      SUPABASE_PUBLISHABLE_KEY: "fixture",
      CHAT_ALLOWED_ORIGINS: origin,
      CHAT_GUESTS_ENABLED: "true",
      CHAT_GATEWAY_TICKET_SECRET: secret,
    },
  };
  return { db, options, gateway: createChatGateway(options) };
}
async function peer(port, identity, authTicket) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin });
  const frames = [];
  const waiters = new Set();
  socket.on("message", (bytes) => {
    const f = JSON.parse(bytes);
    frames.push(f);
    for (const fn of waiters) fn(f);
  });
  const next = (match) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(fn);
        reject(new Error(`Missing frame ${JSON.stringify(frames)}`));
      }, 2000);
      const fn = (f) => {
        if (match(f)) {
          clearTimeout(timer);
          waiters.delete(fn);
          resolve(f);
        }
      };
      waiters.add(fn);
    });
  await once(socket, "open");
  const auth = next((f) => f.type === "authenticated" || f.type === "auth_error");
  socket.send(
    JSON.stringify(
      identity === "user" || identity === "user2"
        ? { type: "authenticate", token: identity === "user2" ? "fixture-second" : "fixture" }
        : { type: "authenticate_guest", ticket: authTicket ?? ticket(identity), guestId: B },
    ),
  );
  const result = await auth;
  return {
    socket,
    frames,
    result,
    next,
    send: async (frame) => {
      const ack = next((f) => f.requestId === frame.requestId);
      socket.send(JSON.stringify(frame));
      return ack;
    },
  };
}
test("guest sockets: two guests, member, own-identity persistence, DM fanout, replay, leases and receipts", async () => {
  const { db, gateway } = await fixture();
  const { port } = await gateway.listen();
  const peers = [];
  try {
    const a = await peer(port, A),
      a2 = await peer(port, A),
      b = await peer(port, B),
      u = await peer(port, "user");
    peers.push(a, a2, b, u);
    for (const p of peers) {
      assert.equal(p.result.type, "authenticated");
      assert.equal((await p.send({ type: "join", requestId: randomUUID(), target })).ok, true);
    }
    assert.equal(a.result.guestId, A);
    const clientMessageId = randomUUID();
    const fanout = b.next((f) => f.type === "message" && !f.replay);
    const ack = await a.send({
      type: "send_message",
      requestId: randomUUID(),
      target,
      body: "Guest persisted",
      clientMessageId,
      senderGuestId: B,
    });
    assert.equal(ack.ok, true);
    assert.equal(ack.message.senderGuestId, A);
    await fanout;
    assert.equal(
      (
        await a.send({
          type: "send_message",
          requestId: randomUUID(),
          target,
          body: "Guest persisted",
          clientMessageId,
        })
      ).message.id,
      ack.message.id,
    );
    assert.equal(
      (
        await b.send({
          type: "device_received",
          requestId: randomUUID(),
          target,
          messageIds: [ack.message.id],
        })
      ).ok,
      true,
    );
    assert.equal(
      (
        await a.send({
          type: "device_received",
          requestId: randomUUID(),
          target,
          messageIds: [ack.message.id],
        })
      ).ok,
      false,
    );
    const dm = { roomId: null, conversationId: D };
    assert.equal((await a.send({ type: "join", requestId: randomUUID(), target: dm })).ok, true);
    const notification = b.next((f) => f.type === "message" && f.target.conversationId === D);
    assert.equal(
      (
        await a.send({
          type: "send_message",
          requestId: randomUUID(),
          target: dm,
          body: "Mixed DM",
          clientMessageId: randomUUID(),
        })
      ).ok,
      true,
    );
    await notification;
    assert.equal(
      (
        await a.send({
          type: "join",
          requestId: randomUUID(),
          target: { roomId: randomUUID(), conversationId: null },
        })
      ).ok,
      false,
    );
    const mixed = a2.next((f) => f.type === "message" && !f.replay);
    assert.equal(
      (
        await u.send({
          type: "send_message",
          requestId: randomUUID(),
          target,
          body: "Member to guests",
          clientMessageId: randomUUID(),
        })
      ).ok,
      true,
    );
    await mixed;
    a.socket.close();
    await once(a.socket, "close");
    const reconnect = await peer(port, A);
    peers.push(reconnect);
    const replay = reconnect.next((f) => f.type === "message" && f.replay);
    assert.equal(
      (await reconnect.send({ type: "join", requestId: randomUUID(), target })).ok,
      true,
    );
    await replay;
    assert.equal(Number((await db.query("SELECT count(*) n FROM chat_messages")).rows[0].n), 3);
    assert.equal(
      (await db.query("SELECT count(*) n FROM chat_guest_gateway_receipts")).rows[0].n,
      1,
    );
    const state = a2.next((f) => f.type === "delivery_state");
    a2.socket.send(
      JSON.stringify({ type: "get_delivery_state", target, messageIds: [ack.message.id] }),
    );
    assert.equal(Number((await state).receipts[0].recipient_count), 1);
    await db.query("INSERT INTO chat_device_receipts VALUES($1,$2,$3)", [
      ack.message.id,
      U,
      randomUUID(),
    ]);
    const mixedState = a2.next((f) => f.type === "delivery_state");
    a2.socket.send(
      JSON.stringify({ type: "get_delivery_state", target, messageIds: [ack.message.id] }),
    );
    assert.equal(Number((await mixedState).receipts[0].recipient_count), 2);
  } finally {
    for (const p of peers) p.socket.close();
    await gateway.close();
    await db.close();
  }
});
test("guest auth rejects tampering, expiry, replay across restart, revoked session and browser SQL access; activation stays off", async () => {
  const { db, gateway, options } = await fixture();
  let active = gateway;
  const peers = [];
  try {
    let { port } = await active.listen();
    const reusable = ticket(A);
    const p = await peer(port, A, reusable);
    peers.push(p);
    assert.equal(p.result.type, "authenticated");
    for (const invalid of [
      reusable,
      reusable + "x",
      ticket(A, randomUUID(), Math.floor(Date.now() / 1000) - 1),
      ticket(randomUUID()),
    ]) {
      const bad = await peer(port, A, invalid);
      peers.push(bad);
      assert.equal(bad.result.type, "auth_error");
    }
    for (const p of peers) p.socket.close();
    await active.close();
    active = createChatGateway(options);
    port = (await active.listen()).port;
    const replay = await peer(port, A, reusable);
    peers.push(replay);
    assert.equal(replay.result.type, "auth_error");
    const valid = await peer(port, B);
    peers.push(valid);
    await db.exec(`UPDATE chat_guest_sessions SET revoked_at=now() WHERE id='${B}'`);
    const closed = once(valid.socket, "close");
    valid.socket.send(JSON.stringify({ type: "ping" }));
    await closed;
    await db.exec("UPDATE chat_device_settings SET enabled=false");
    const off = await peer(port, A);
    peers.push(off);
    assert.equal(off.result.type, "auth_error");
    await db.exec("SET ROLE authenticated");
    await assert.rejects(() => db.query(`SELECT chat_guest_gateway_session('${A}')`));
    await assert.rejects(() => db.query("SELECT * FROM chat_guest_gateway_receipts"));
    await db.exec("RESET ROLE");
  } finally {
    for (const p of peers) p.socket.close();
    await active.close();
    await db.close();
  }
});

test("four directional DM pairs persist exactly once; active-session lobby/DM permissions remain independent", async () => {
  const { db, gateway } = await fixture();
  const { port } = await gateway.listen();
  const peers = [];
  try {
    const a = await peer(port, A),
      b = await peer(port, B),
      u = await peer(port, "user"),
      v = await peer(port, "user2");
    peers.push(a, b, u, v);
    const dm = { roomId: null, conversationId: D };
    for (const [sender, recipient, senderId, recipientId, senderType, recipientType] of [
      [a, b, A, B, "guest", "guest"],
      [a, u, A, U, "guest", "user"],
      [u, a, U, A, "user", "guest"],
      [u, v, U, V, "user", "user"],
    ]) {
      await db.exec(
        "DELETE FROM chat_conversation_members; DELETE FROM chat_guest_conversation_members;",
      );
      for (const [id, type] of [
        [senderId, senderType],
        [recipientId, recipientType],
      ])
        await db.query(
          type === "user"
            ? "INSERT INTO chat_conversation_members VALUES($1,$2)"
            : "INSERT INTO chat_guest_conversation_members VALUES($1,$2,0)",
          [D, id],
        );
      for (const p of [sender, recipient])
        assert.equal(
          (await p.send({ type: "join", requestId: randomUUID(), target: dm })).ok,
          true,
        );
      const id = randomUUID();
      const fanout = recipient.next(
        (f) => f.type === "message" && !f.replay && f.target.conversationId === D,
      );
      const message = {
        type: "send_message",
        requestId: randomUUID(),
        target: dm,
        body: `${senderType} to ${recipientType}`,
        clientMessageId: id,
        senderUserId: V,
        senderGuestId: B,
      };
      const ack = await sender.send(message);
      assert.equal(ack.ok, true);
      assert.equal((await fanout).messageId, ack.message.id);
      assert.equal(
        senderType === "user" ? ack.message.senderUserId : ack.message.senderGuestId,
        senderId,
      );
      const duplicate = await sender.send({ ...message, requestId: randomUUID() });
      assert.equal(duplicate.message.id, ack.message.id);
    }
    assert.equal(Number((await db.query("SELECT count(*) n FROM chat_messages")).rows[0].n), 4);
    await db.query("INSERT INTO chat_messaging_permissions VALUES('user',$1,false,true)", [U]);
    assert.equal(
      (await u.send({ type: "join", requestId: randomUUID(), target, retainTargets: true })).ok,
      true,
    );
    assert.equal(
      (
        await u.send({
          type: "send_message",
          requestId: randomUUID(),
          target,
          body: "Denied lobby",
          clientMessageId: randomUUID(),
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await u.send({
          type: "send_message",
          requestId: randomUUID(),
          target: dm,
          body: "Allowed DM",
          clientMessageId: randomUUID(),
        })
      ).ok,
      true,
    );
    await db.query(
      "UPDATE chat_messaging_permissions SET lobby_allowed=true,dm_allowed=false WHERE target_id=$1",
      [U],
    );
    assert.equal(
      (
        await u.send({
          type: "send_message",
          requestId: randomUUID(),
          target: dm,
          body: "Denied DM",
          clientMessageId: randomUUID(),
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await u.send({
          type: "send_message",
          requestId: randomUUID(),
          target,
          body: "Allowed lobby",
          clientMessageId: randomUUID(),
        })
      ).ok,
      true,
    );
    await db.query("INSERT INTO chat_messaging_permissions VALUES('guest',$1,false,false)", [A]);
    assert.equal((await a.send({ type: "join", requestId: randomUUID(), target })).ok, true);
    assert.equal(
      (
        await a.send({
          type: "send_message",
          requestId: randomUUID(),
          target,
          body: "Denied guest",
          clientMessageId: randomUUID(),
        })
      ).ok,
      false,
    );
    assert.equal(Number((await db.query("SELECT count(*) n FROM chat_messages")).rows[0].n), 6);
  } finally {
    for (const p of peers) p.socket.terminate();
    await gateway.close();
    await db.close();
  }
});
