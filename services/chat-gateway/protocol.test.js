import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";
import {
  authorizeTarget,
  filterAuthorizedRecipients,
  parseTarget,
  persistChatMessage,
  persistThenNotify,
  targetKey,
  verifyGuestGatewayTicket,
} from "./protocol.js";

const userId = "11111111-1111-4111-8111-111111111111";
const guestId = "22222222-2222-4222-8222-222222222222";
const roomId = "33333333-3333-4333-8333-333333333333";
const messageId = "44444444-4444-4444-8444-444444444444";
const secret = "test-only-signing-secret-with-32-chars";

function makeTicket(claimOverrides = {}) {
  const payload = Buffer.from(
    JSON.stringify({
      aud: "yaarzo-chat-gateway",
      exp: 1_700_000_030,
      iat: 1_700_000_000,
      iss: "yaarzo-app",
      jti: randomUUID(),
      sub: guestId,
      typ: "guest",
      ...claimOverrides,
    }),
  ).toString("base64url");
  const signingInput = `v1.${payload}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

test("accepts one room or conversation target and rejects ambiguous targets", () => {
  const room = parseTarget({ roomId, conversationId: null });
  assert.deepEqual(room, { roomId, conversationId: null });
  assert.equal(targetKey(room), `room:${roomId}`);
  assert.equal(parseTarget({ roomId, conversationId: messageId }), null);
  assert.equal(parseTarget({ roomId: null, conversationId: null }), null);
  assert.equal(parseTarget({ roomId: "not-a-uuid", conversationId: null }), null);
});

test("verifies a signed, short-lived, single-use guest ticket", () => {
  const ticket = makeTicket();
  const consumed = new Set();
  const consume = (jti) => !consumed.has(jti) && Boolean(consumed.add(jti));
  const valid = verifyGuestGatewayTicket(ticket, secret, 1_700_000_001, consume);
  assert.deepEqual(valid, {
    guestId,
    expiresAt: 1_700_000_030,
    nonce: JSON.parse(Buffer.from(ticket.split(".")[1], "base64url")).jti,
  });
  assert.equal(verifyGuestGatewayTicket(ticket, secret, 1_700_000_001, consume), null);
  assert.equal(
    verifyGuestGatewayTicket(ticket, `${secret}x`, 1_700_000_001, () => true),
    null,
  );
  assert.equal(
    verifyGuestGatewayTicket(makeTicket({ exp: 1_699_999_999 }), secret, 1_700_000_001, () => true),
    null,
  );
});

test("authorizes a guest target using the server-verified guest identity", async () => {
  const rpc = async (name, args) => {
    assert.equal(name, "chat_list_messages");
    assert.equal(args._guest_id, guestId);
    assert.equal(args._user_id, null);
    return { data: [], error: null };
  };
  assert.equal(
    await authorizeTarget({ rpc }, { userId: null, guestId }, { roomId, conversationId: null }),
    true,
  );
});

test("rejects room or DM subscriptions when the existing authorization RPC denies them", async () => {
  const rpc = async (_name, args) => {
    assert.equal(args._user_id, userId);
    assert.equal(args._guest_id, null);
    return { data: null, error: { message: "forbidden" } };
  };
  assert.equal(
    await authorizeTarget({ rpc }, { userId, guestId: null }, { roomId, conversationId: null }),
    false,
  );
});

test("delivers private events only to recipients whose current target authorization succeeds", async () => {
  const authorized = { actor: { userId, guestId: null }, target: { roomId, conversationId: null } };
  const denied = {
    actor: { userId: "99999999-9999-4999-8999-999999999999", guestId: null },
    target: { roomId, conversationId: null },
  };
  const rpc = async (_name, args) => ({
    data: [],
    error: args._user_id === userId ? null : { message: "forbidden" },
  });
  const result = await filterAuthorizedRecipients(
    { rpc },
    [authorized, denied],
    (recipient) => recipient.actor,
    (recipient) => recipient.target,
  );
  assert.deepEqual(result.allowed, [authorized]);
  assert.deepEqual(result.denied, [denied]);
});

test("persists through the existing idempotent chat RPC and maps the committed row", async () => {
  const rpc = async (name, args) => {
    assert.equal(name, "chat_send_message");
    assert.equal(args._user_id, userId);
    assert.equal(args._guest_id, null);
    return {
      data: {
        id: messageId,
        seq: 7,
        sender_user_id: userId,
        sender_guest_id: null,
        sender_name: "Member",
        sender_avatar_url: null,
        body: args._body,
        kind: "text",
        reply_to_id: null,
        created_at: "2026-12-20T00:00:00.000Z",
        edited_at: null,
        deleted_at: null,
        client_message_id: args._client_message_id,
      },
      error: null,
    };
  };
  const result = await persistChatMessage(
    { rpc },
    { userId, guestId: null },
    {
      target: { roomId, conversationId: null },
      clientMessageId: randomUUID(),
      body: "Hello",
      replyToId: null,
      attachmentPaths: [],
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.message.id, messageId);
  assert.equal(result.message.seq, 7);
  assert.equal(result.message.body, "Hello");
});

test("notifies room subscribers only after persistence succeeds", async () => {
  const events = [];
  const admin = {
    rpc: async () => {
      events.push("persisted");
      return {
        data: {
          id: messageId,
          seq: 8,
          sender_user_id: userId,
          sender_guest_id: null,
          sender_name: "Member",
          body: "Hello",
          kind: "text",
          created_at: "2026-12-20T00:00:00.000Z",
          client_message_id: randomUUID(),
        },
        error: null,
      };
    },
  };
  const result = await persistThenNotify(
    admin,
    { userId, guestId: null },
    { target: { roomId, conversationId: null }, clientMessageId: randomUUID(), body: "Hello" },
    async () => events.push("notified"),
  );
  assert.equal(result.ok, true);
  assert.deepEqual(events, ["persisted", "notified"]);
});

test("does not notify when the Supabase write fails", async () => {
  let notified = false;
  const admin = { rpc: async () => ({ data: null, error: { message: "forbidden" } }) };
  const result = await persistThenNotify(
    admin,
    { userId, guestId: null },
    { target: { roomId, conversationId: null }, clientMessageId: randomUUID(), body: "Hello" },
    async () => {
      notified = true;
    },
  );
  assert.equal(result.ok, false);
  assert.equal(notified, false);
});
test("persistence success survives fanout failure and same-ID fallback", async () => {
  const rows = new Map(),
    clientMessageId = randomUUID();
  const admin = {
    rpc: async (_name, args) => {
      if (!rows.has(args._client_message_id))
        rows.set(args._client_message_id, {
          id: messageId,
          seq: 1,
          client_message_id: clientMessageId,
          sender_name: "Fixture",
          kind: "text",
          created_at: "2026-12-21T00:00:00Z",
        });
      return { data: rows.get(args._client_message_id), error: null };
    },
  };
  const command = { target: { roomId, conversationId: null }, clientMessageId, body: "Fixture" };
  const first = await persistThenNotify(admin, { userId, guestId: null }, command, async () => {
    throw Error("fanout failed");
  });
  assert.equal(first.ok, true);
  assert.equal(first.fanoutPending, true);
  const retry = await persistChatMessage(admin, { userId, guestId: null }, command);
  assert.equal(retry.message.id, first.message.id);
  assert.equal(rows.size, 1);
});
