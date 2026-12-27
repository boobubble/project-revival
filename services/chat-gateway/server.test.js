import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { WebSocket } from "ws";
import { persistChatMessage } from "./protocol.js";
import { createChatGateway } from "./server-secure.js";
import { createAccountVerifier } from "./authentication.js";
import { generateKeyPair, SignJWT, decodeJwt } from "jose";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  c = "33333333-3333-4333-8333-333333333333";
const room = "44444444-4444-4444-8444-444444444444",
  dm = "55555555-5555-4555-8555-555555555555";
const target = { roomId: room, conversationId: null },
  origin = "https://fixture.yaarzo.test";
function fixture({
  blocked = false,
  failWrites = false,
  failReady = false,
  failFanout = false,
  dropAck = false,
  heartbeatMs = 30000,
  state = null,
} = {}) {
  const rows = state?.rows ?? new Map(),
    presence = [],
    leases = state?.leases ?? new Map(),
    receipts = state?.receipts ?? new Map();
  const admin = {
    from: (table) => {
      let query, ids;
      query = {
        select: () => query,
        in: (_key, value) => {
          ids = value;
          return query;
        },
        eq: () => query,
        or: () => query,
        limit: async () => ({
          data: blocked && table === "chat_user_blocks" ? [{ blocker_id: b }] : [],
          error: null,
        }),
        then: (resolve) =>
          Promise.resolve({
            data:
              table === "chat_conversation_members"
                ? [{ user_id: a }, { user_id: b }]
                : table === "chat_messages"
                  ? [...rows.values()].filter((r) => ids?.includes(r.id))
                  : [],
            error:
              failFanout && table === "chat_conversation_members"
                ? { message: "fixture dependency failure" }
                : null,
          }).then(resolve),
      };
      return query;
    },
    rpc: async (name, args = {}) => {
      if (args._user_id === c || args._guest_id) return { error: { message: "forbidden" } };
      if (name === "chat_send_message") {
        if (failWrites) return { data: null, error: { message: "database_unavailable" } };
        if (!rows.has(args._client_message_id))
          rows.set(args._client_message_id, {
            id: randomUUID(),
            seq: rows.size + 1,
            client_message_id: args._client_message_id,
            sender_user_id: args._user_id,
            sender_name: "Fixture",
            body: args._body,
            kind: "text",
            created_at: new Date().toISOString(),
            room_id: args._room_id,
            conversation_id: args._conversation_id,
          });
        if (dropAck)
          for (const peer of gateway.webSocketServer.clients)
            if (peer.actor?.userId === a) peer.close(1012, "fixture dropped acknowledgment");
        return { data: rows.get(args._client_message_id), error: null };
      }
      if (name === "chat_gateway_dependencies") return { data: !failReady, error: null };
      if (name === "chat_list_device_presence")
        return {
          data: [...leases.values()]
            .filter((l) => l.room_id === args._room_id)
            .map((l) => ({ user_id: l.user_id })),
          error: null,
        };
      if (name === "chat_heartbeat") presence.push(args);
      if (name === "chat_list_messages")
        return {
          data: [...rows.values()].filter(
            (r) => r.room_id === args._room_id && r.conversation_id === args._conversation_id,
          ),
          error: null,
        };
      return { data: null, error: null };
    },
  };
  const gateway = createChatGateway({
    admin,
    typingTimeoutMs: 30,
    heartbeatMs,
    makeUserClient: (token) => ({
      rpc: async (name, args = {}) => {
        const user = decodeJwt(token).sub;
        if (name === "chat_device_lease") {
          const key = `${user}:${args._device_id}`;
          if (args._active) leases.set(key, { user_id: user, room_id: args._room_id });
          else leases.delete(key);
          return { data: null, error: null };
        }
        if (name === "chat_device_received") {
          const messages = args._message_ids.map((id) =>
            [...rows.values()].find((r) => r.id === id),
          );
          if (user === c || messages.some((r) => !r || r.sender_user_id === user) || blocked)
            return { error: { message: "forbidden" } };
          for (const row of messages)
            receipts.set(`${row.id}:${user}:${args._device_id}`, {
              message_id: row.id,
              user_id: user,
              device_id: args._device_id,
            });
          return { error: null };
        }
        if (name === "chat_delivery_state")
          return {
            data: args._message_ids.map((id) => {
              const r = [...receipts.values()].filter((r) => r.message_id === id);
              return {
                message_id: id,
                recipient_count: new Set(r.map((r) => r.user_id)).size,
                device_count: r.length,
                read_count: 0,
              };
            }),
            error: null,
          };
        return { data: true, error: null };
      },
    }),
    verifyAccount: async (token) => {
      if (state?.revoked) throw new Error("Revoked fixture account");
      return createAccountVerifier(
        "https://fixture.supabase.co",
        {
          getUser: async (token) => ({ data: { user: { id: decodeJwt(token).sub } }, error: null }),
        },
        publicKey,
      )(token);
    },
    env: {
      PORT: "0",
      HOST: "127.0.0.1",
      SUPABASE_URL: "https://fixture.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "fixture-only",
      SUPABASE_PUBLISHABLE_KEY: "fixture-only",
      CHAT_ALLOWED_ORIGINS: origin,
    },
  });
  return { gateway, rows, presence, leases, receipts, admin };
}
async function connect(port, id, socketOptions = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin, ...socketOptions }),
    frames = [],
    listeners = new Set();
  socket.on("message", (data) => {
    const f = JSON.parse(data.toString());
    frames.push(f);
    for (const fn of listeners) fn(f);
  });
  const next = (predicate) =>
    new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        listeners.delete(fn);
        reject(Error(`Missing frame; got ${JSON.stringify(frames)}`));
      }, 2000);
      const fn = (f) => {
        if (predicate(f)) {
          clearTimeout(timeout);
          listeners.delete(fn);
          resolve(f);
        }
      };
      listeners.add(fn);
    });
  await once(socket, "open");
  const authenticated = next((f) => f.type === "authenticated");
  const token = await new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "ES256" })
    .setSubject(id)
    .setIssuer("https://fixture.supabase.co/auth/v1")
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
  socket.send(JSON.stringify({ type: "authenticate", token }));
  await authenticated;
  const send = async (frame) => {
    const ack = next((f) => f.requestId === frame.requestId);
    socket.send(JSON.stringify(frame));
    return ack;
  };
  return { socket, frames, next, send };
}
test("real local sockets: room/DM isolation, idempotency, typing expiration, reads and multiple tabs", async () => {
  const { gateway, rows, presence } = fixture(),
    address = await gateway.listen(),
    clients = [];
  try {
    const A = await connect(address.port, a);
    clients.push(A);
    const A2 = await connect(address.port, a);
    clients.push(A2);
    const B = await connect(address.port, b);
    clients.push(B);
    const C = await connect(address.port, c);
    clients.push(C);
    for (const peer of [A, A2, B])
      assert.equal(
        (await peer.send({ type: "room.join", requestId: randomUUID(), target })).ok,
        true,
      );
    assert.equal((await C.send({ type: "room.join", requestId: randomUUID(), target })).ok, false);
    const received = B.next((f) => f.type === "message");
    const command = {
      type: "room.message",
      requestId: randomUUID(),
      target,
      body: "local fixture",
      clientMessageId: randomUUID(),
    };
    assert.equal((await A.send(command)).ok, true);
    await received;
    assert.equal((await A.send({ ...command, requestId: randomUUID() })).ok, true);
    assert.equal(rows.size, 1);
    assert.equal(B.frames.filter((f) => f.type === "message").length, 1);
    assert.equal(
      C.frames.some((f) => f.type === "message"),
      false,
    );
    const typingStart = B.next((f) => f.type === "typing" && f.active),
      typingStop = B.next((f) => f.type === "typing" && !f.active);
    A.socket.send(JSON.stringify({ type: "room.typing.start", target }));
    await typingStart;
    await typingStop;
    assert.equal(
      (await B.send({ type: "room.read", requestId: randomUUID(), target, seq: 999 })).ok,
      false,
    );
    assert.equal(
      (await B.send({ type: "room.read", requestId: randomUUID(), target, seq: 1 })).ok,
      true,
    );
    const closed = once(A.socket, "close");
    A.socket.close();
    await closed;
    assert.equal(
      presence.some((p) => p._user_id === a && p._status === "offline"),
      false,
    );
    const dmTarget = { roomId: null, conversationId: dm };
    const roomOffline = B.next(
      (f) => f.type === "presence" && f.status === "offline" && f.userId === a,
    );
    await A2.send({ type: "dm.join", requestId: randomUUID(), target: dmTarget });
    await roomOffline;
    const privateMessage = B.next((f) => f.type === "message" && f.target.conversationId === dm);
    assert.equal(
      (
        await A2.send({
          type: "dm.send",
          requestId: randomUUID(),
          target: dmTarget,
          body: "private fixture",
          clientMessageId: randomUUID(),
        })
      ).ok,
      true,
    );
    await privateMessage;
    assert.equal(
      C.frames.some((f) => f.target?.conversationId === dm),
      false,
    );
    const finalClose = once(A2.socket, "close");
    A2.socket.close();
    await finalClose;
    const ready = await (await fetch(`http://127.0.0.1:${address.port}/ready`)).json();
    assert.equal(ready.ready, true);
    assert.equal(ready.acceptanceVerified, false);
    assert.equal(ready.guestsEnabled, false);
  } finally {
    for (const client of clients) client.socket.terminate();
    await gateway.close();
  }
});
test("real local socket rejects invalid authentication and unsupported origin", async () => {
  const { gateway } = fixture(),
    address = await gateway.listen();
  try {
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/chat`, { origin });
    await once(socket, "open");
    const closed = once(socket, "close");
    socket.send(JSON.stringify({ type: "authenticate", token: "invalid" }));
    assert.equal((await closed)[0], 1008);
    const denied = new WebSocket(`ws://127.0.0.1:${address.port}/chat`, {
      origin: "https://untrusted.test",
    });
    const [error] = await once(denied, "error");
    assert.match(error.message, /403/);
  } finally {
    await gateway.close();
  }
});

test("blocking and database failure do not deliver private events or false success", async () => {
  for (const settings of [{ blocked: true }, { failWrites: true }]) {
    const { gateway } = fixture(settings),
      address = await gateway.listen();
    const clients = [];
    try {
      const A = await connect(address.port, a);
      clients.push(A);
      const B = await connect(address.port, b);
      clients.push(B);
      for (const peer of clients)
        await peer.send({ type: "join", requestId: randomUUID(), target });
      const result = await A.send({
        type: "room.message",
        requestId: randomUUID(),
        target,
        body: "private fixture",
        clientMessageId: randomUUID(),
      });
      assert.equal(result.ok, !settings.failWrites);
      assert.equal(
        B.frames.some((frame) => frame.type === "message"),
        false,
      );
    } finally {
      for (const client of clients) client.socket.terminate();
      await gateway.close();
    }
  }
});

test("durable acknowledgment duplicates, unauthorized actors, multi-device and restart replay", async () => {
  let state = fixture(),
    address = await state.gateway.listen(),
    clients = [];
  const t = { roomId: null, conversationId: dm };
  try {
    const A = await connect(address.port, a),
      B = await connect(address.port, b),
      B2 = await connect(address.port, b),
      C = await connect(address.port, c);
    clients.push(A, B, B2, C);
    await A.send({ type: "join", requestId: randomUUID(), target: t });
    const sent = await A.send({
      type: "send_message",
      requestId: randomUUID(),
      target: t,
      clientMessageId: randomUUID(),
      body: "fixture",
    });
    assert.equal(sent.state, "server_accepted");
    assert.equal(
      A.frames.some((f) => f.type === "dm.message.delivered"),
      false,
    );
    const cmd = { type: "device_received", target: t, messageIds: [sent.message.id] };
    for (const peer of [B, B, B2])
      assert.equal((await peer.send({ ...cmd, requestId: randomUUID() })).ok, true);
    assert.equal(state.receipts.size, 2);
    for (const peer of [C, A])
      assert.equal((await peer.send({ ...cmd, requestId: randomUUID() })).ok, false);
    for (const peer of [B, B2]) {
      const closed = once(peer.socket, "close");
      peer.socket.close();
      await closed;
    }
    const offline = await A.send({
      type: "send_message",
      requestId: randomUUID(),
      target: t,
      clientMessageId: randomUUID(),
      body: "offline fixture",
    });
    for (const p of clients) p.socket.terminate();
    await state.gateway.close();
    state = fixture({ state });
    address = await state.gateway.listen();
    clients = [];
    const sender = await connect(address.port, a),
      recipient = await connect(address.port, b);
    clients.push(sender, recipient);
    const recovered = sender.next((f) => f.type === "delivery_state");
    sender.socket.send(
      JSON.stringify({ type: "get_delivery_state", target: t, messageIds: [sent.message.id] }),
    );
    assert.equal((await recovered).receipts[0].device_count, 2);
    const replay = recipient.next(
      (f) => f.type === "message" && f.messageId === offline.message.id,
    );
    await recipient.send({ type: "join", requestId: randomUUID(), target: t });
    await replay;
    assert.equal(
      (await recipient.send({ ...cmd, messageIds: [offline.message.id], requestId: randomUUID() }))
        .ok,
      true,
    );
    assert.equal(state.rows.size, 2);
  } finally {
    for (const p of clients) p.socket.terminate();
    await state.gateway.close();
  }
});

test("cross-room, explicit leave and mixed fallback leases never mark other devices offline", async () => {
  const state = fixture(),
    address = await state.gateway.listen(),
    clients = [];
  const other = { roomId: "66666666-6666-4666-8666-666666666666", conversationId: null };
  try {
    const A = await connect(address.port, a),
      A2 = await connect(address.port, a),
      B = await connect(address.port, b),
      B2 = await connect(address.port, b);
    clients.push(A, A2, B, B2);
    for (const p of [A, B]) await p.send({ type: "join", requestId: randomUUID(), target });
    for (const p of [A2, B2])
      await p.send({ type: "join", requestId: randomUUID(), target: other });
    const left = A.next((f) => f.type === "room.left"),
      offline = B.next((f) => f.type === "presence" && f.userId === a && f.status === "offline");
    A.socket.send(JSON.stringify({ type: "leave", target }));
    await left;
    await offline;
    assert.equal(
      [...state.leases.values()].some((l) => l.user_id === a && l.room_id === other.roomId),
      true,
    );
    assert.equal(
      B2.frames.some((f) => f.userId === a && f.status === "offline"),
      false,
    );
    state.leases.set("fallback-tab", { user_id: a, room_id: other.roomId });
    const closed = once(A2.socket, "close");
    A2.socket.terminate();
    await closed;
    await B2.send({ type: "join", requestId: randomUUID(), target: other });
    assert.equal(
      B2.frames.some((f) => f.userId === a && f.status === "offline"),
      false,
    );
  } finally {
    for (const p of clients) p.socket.terminate();
    await state.gateway.close();
  }
});

test("readiness outage keeps liveness separate and acceptance false", async () => {
  const { gateway } = fixture({ failReady: true }),
    address = await gateway.listen();
  try {
    assert.equal((await fetch(`http://127.0.0.1:${address.port}/health`)).status, 200);
    const ready = await fetch(`http://127.0.0.1:${address.port}/ready`);
    assert.equal(ready.status, 503);
    assert.equal((await ready.json()).acceptanceVerified, false);
  } finally {
    await gateway.close();
  }
});

test("missing pong cleans final room device without false identity-wide offline", async () => {
  const state = fixture({ heartbeatMs: 50 }),
    address = await state.gateway.listen(),
    clients = [];
  try {
    const A = await connect(address.port, a, { autoPong: false }),
      B = await connect(address.port, b);
    clients.push(A, B);
    for (const p of clients) await p.send({ type: "join", requestId: randomUUID(), target });
    const offline = B.next(
      (f) => f.type === "presence" && f.userId === a && f.status === "offline",
    );
    const frame = await offline;
    assert.equal(frame.scope, "room");
    assert.equal(
      [...state.leases.values()].some((l) => l.user_id === a),
      false,
    );
  } finally {
    for (const p of clients) p.socket.terminate();
    await state.gateway.close();
  }
});

test("persisted message survives fanout dependency failure and lost socket acknowledgment", async () => {
  for (const settings of [{ failFanout: true }, { dropAck: true }]) {
    const state = fixture(settings),
      address = await state.gateway.listen();
    let A;
    try {
      A = await connect(address.port, a);
      const t = { roomId: null, conversationId: dm };
      await A.send({ type: "join", requestId: randomUUID(), target: t });
      const command = {
        type: "send_message",
        requestId: randomUUID(),
        target: t,
        clientMessageId: randomUUID(),
        body: "failure fixture",
      };
      if (settings.dropAck) {
        const close = once(A.socket, "close");
        A.socket.send(JSON.stringify(command));
        await close;
      } else {
        const ack = await A.send(command);
        assert.equal(ack.ok, true);
        assert.equal(ack.fanoutPending, true);
      }
      const fallback = await persistChatMessage(state.admin, { userId: a, guestId: null }, command);
      assert.equal(fallback.ok, true);
      assert.equal(state.rows.size, 1);
    } finally {
      A?.socket.terminate();
      await state.gateway.close();
    }
  }
});
test("real read-only diagnostic authenticates without device leases or persisted writes", async () => {
  const f = fixture();
  const { port } = await f.gateway.listen();
  const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin });
  try {
    await once(socket, "open");
    const next = once(socket, "message");
    const signed = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256" })
      .setSubject(a)
      .setIssuer("https://fixture.supabase.co/auth/v1")
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
    socket.send(JSON.stringify({ type: "authenticate", token: signed, diagnostic: true }));
    const [raw] = await next;
    assert.deepEqual(JSON.parse(raw.toString()), {
      type: "diagnostic_authenticated",
      userId: a,
      protocol: 3,
    });
    assert.equal(f.leases.size, 0);
    assert.equal(f.rows.size, 0);
  } finally {
    socket.terminate();
    await f.gateway.close();
  }
});
test("read-only diagnostic ping returns matching nonce without leases or message writes", async () => {
  const f = fixture();
  const { port } = await f.gateway.listen();
  const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin });
  try {
    await once(socket, "open");
    const signed = await new SignJWT({ role: "authenticated" }).setProtectedHeader({ alg: "ES256" })
      .setSubject(a).setIssuer("https://fixture.supabase.co/auth/v1").setAudience("authenticated")
      .setIssuedAt().setExpirationTime("5m").sign(privateKey);
    const authenticated = once(socket, "message");
    socket.send(JSON.stringify({ type: "authenticate", token: signed, diagnostic: true, diagnosticPing: true }));
    assert.equal(JSON.parse((await authenticated)[0].toString()).type, "diagnostic_authenticated");
    const received = once(socket, "message");
    socket.send(JSON.stringify({ type: "ping", nonce: "latency-123" }));
    const pong = JSON.parse((await received)[0].toString());
    assert.equal(pong.type, "pong"); assert.equal(pong.nonce, "latency-123");
    assert.equal(Number.isFinite(Date.parse(pong.serverTime)), true);
    assert.equal(f.leases.size, 0); assert.equal(f.rows.size, 0);
  } finally { socket.terminate(); await f.gateway.close(); }
});
test("existing per-socket flood and per-IP connection guards reject excess; shutdown closes sockets", async () => {
  const f = fixture();
  const { port } = await f.gateway.listen();
  const clients = [];
  try {
    for (let i = 0; i < 5; i++) {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin });
      await once(socket, "open");
      clients.push(socket);
    }
    const denied = new WebSocket(`ws://127.0.0.1:${port}/chat`, { origin });
    const error = await new Promise((resolve) => denied.once("error", resolve));
    assert.match(error.message, /429/);
    const flooded = clients[0];
    const closed = once(flooded, "close");
    for (let i = 0; i < 31; i++) flooded.send(JSON.stringify({ type: "ping" }));
    const [code] = await closed;
    assert.equal(code, 1008);
    const shutdownCloses = clients
      .filter((socket) => socket.readyState !== WebSocket.CLOSED)
      .map((socket) => once(socket, "close"));
    await f.gateway.close();
    const codes = await Promise.all(shutdownCloses);
    assert.ok(codes.every(([code]) => code === 1001));
    assert.ok(clients.every((socket) => socket.readyState === WebSocket.CLOSED));
  } finally {
    for (const socket of clients) socket.terminate();
    if (f.gateway.httpServer.listening) await f.gateway.close();
  }
});

test("socket self-delete is denied for both members in rooms and DMs without touching history", async () => {
  const { gateway, rows } = fixture(),
    address = await gateway.listen(),
    clients = [];
  try {
    for (const id of [a, b]) {
      const peer = await connect(address.port, id);
      clients.push(peer);
      for (const t of [target, { roomId: null, conversationId: dm }]) {
        await peer.send({ type: "room.join", requestId: randomUUID(), target: t });
        const sent = await peer.send({
          type: "room.message",
          requestId: randomUUID(),
          target: t,
          clientMessageId: randomUUID(),
          body: "Retained message",
        });
        assert.equal(sent.ok, true);
        const before = JSON.stringify([...rows.values()]);
        const rejected = await peer.send({
          type: "room.message.delete",
          requestId: randomUUID(),
          target: t,
          messageId: sent.message.id,
          userId: c,
        });
        assert.equal(rejected.code, "message_deletion_disabled");
        assert.equal(JSON.stringify([...rows.values()]), before);
      }
    }
  } finally {
    for (const peer of clients) peer.socket.close();
    await gateway.close();
  }
});

test("one socket retains independently leased rooms and leaves only the requested room", async () => {
  const state = fixture({ heartbeatMs: 50 }),
    address = await state.gateway.listen(),
    clients = [];
  const other = { roomId: "66666666-6666-4666-8666-666666666666", conversationId: null };
  try {
    const A = await connect(address.port, a),
      B = await connect(address.port, b),
      B2 = await connect(address.port, b);
    clients.push(A, B, B2);
    await B.send({ type: "join", requestId: randomUUID(), target });
    await B2.send({ type: "join", requestId: randomUUID(), target: other });
    for (const t of [target, other]) {
      assert.equal(
        (await A.send({ type: "join", requestId: randomUUID(), target: t, retainTargets: true }))
          .ok,
        true,
      );
    }
    assert.equal([...state.leases.values()].filter((l) => l.user_id === a && l.room_id).length, 2);
    for (const [t, recipient] of [
      [target, B],
      [other, B2],
    ]) {
      const delivery = recipient.next((f) => f.type === "message" && f.target.roomId === t.roomId);
      assert.equal(
        (
          await A.send({
            type: "send_message",
            requestId: randomUUID(),
            target: t,
            clientMessageId: randomUUID(),
            body: "Multi-room retained",
          })
        ).ok,
        true,
      );
      await delivery;
    }
    const left = A.next((f) => f.type === "room.left" && f.target.roomId === room);
    const offline = B.next(
      (f) => f.type === "presence" && f.status === "offline" && f.userId === a,
    );
    A.socket.send(JSON.stringify({ type: "leave", target }));
    await left;
    await offline;
    assert.equal(
      [...state.leases.values()].some((l) => l.user_id === a && l.room_id === room),
      false,
    );
    assert.equal(
      [...state.leases.values()].some((l) => l.user_id === a && l.room_id === other.roomId),
      true,
    );
    assert.equal(
      B2.frames.some((f) => f.type === "presence" && f.status === "offline" && f.userId === a),
      false,
    );
    const closed = once(A.socket, "close"),
      finalOffline = B2.next(
        (f) => f.type === "presence" && f.status === "offline" && f.userId === a,
      );
    A.socket.close();
    await closed;
    await finalOffline;
    assert.equal(
      [...state.leases.values()].some((l) => l.user_id === a),
      false,
    );
  } finally {
    for (const peer of clients) peer.socket.terminate();
    await state.gateway.close();
  }
});

test("malformed join acknowledgments cannot change subscriptions and capacity preserves existing rooms", async () => {
  const state = fixture(),
    address = await state.gateway.listen();
  let A;
  try {
    A = await connect(address.port, a);
    const invalidAck = A.next((f) => f.type === "join_ack" && f.requestId === null);
    A.socket.send(JSON.stringify({ type: "join", requestId: "x".repeat(81), target }));
    const invalid = await invalidAck;
    assert.equal(invalid.ok, false);
    assert.equal(invalid.code, "invalid_request");
    assert.equal(
      [...state.leases.values()].some((l) => l.room_id),
      false,
    );
    for (let i = 1; i <= 8; i++) {
      const t = {
        roomId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        conversationId: null,
      };
      assert.equal(
        (await A.send({ type: "join", requestId: randomUUID(), target: t, retainTargets: true }))
          .ok,
        true,
      );
    }
    const rejected = await A.send({
      type: "join",
      requestId: randomUUID(),
      target,
      retainTargets: true,
    });
    assert.equal(rejected.code, "too_many_targets");
    assert.equal([...state.leases.values()].filter((l) => l.user_id === a && l.room_id).length, 8);
  } finally {
    A?.socket.terminate();
    await state.gateway.close();
  }
});

test("account revocation blocks the next command before heartbeat and prevents persistence", async () => {
  const state = { revoked: false };
  const { gateway, rows } = fixture({ state });
  const { port } = await gateway.listen();
  let peer;
  try {
    peer = await connect(port, a);
    assert.equal((await peer.send({ type: "join", requestId: randomUUID(), target })).ok, true);
    state.revoked = true;
    const closed = once(peer.socket, "close");
    peer.socket.send(
      JSON.stringify({
        type: "send_message",
        requestId: randomUUID(),
        target,
        body: "Must not persist",
        clientMessageId: randomUUID(),
      }),
    );
    const [code] = await closed;
    assert.equal(code, 1008);
    assert.equal(rows.size, 0);
  } finally {
    peer?.socket.terminate();
    await gateway.close();
  }
});
