import { createHmac, timingSafeEqual } from "node:crypto";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_ERRORS = [
  "attachment_not_uploaded",
  "attachment_already_used",
  "dms_disabled",
  "dms_private",
  "empty_message",
  "forbidden",
  "guest_session_invalid",
  "guests_cannot_attach",
  "idempotency_key_reused",
  "invalid_attachment",
  "invalid_attachment_path",
  "invalid_client_message_id",
  "invalid_message",
  "invalid_reply",
  "invalid_sender",
  "invalid_target",
  "message_too_long",
  "profile_missing",
  "rate_limited",
  "restricted",
  "too_many_attachments",
];

export function parseTarget(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const roomId = value.roomId ?? null;
  const conversationId = value.conversationId ?? null;
  if ((roomId === null) === (conversationId === null)) return null;
  if (roomId !== null && (typeof roomId !== "string" || !UUID_PATTERN.test(roomId))) return null;
  if (
    conversationId !== null &&
    (typeof conversationId !== "string" || !UUID_PATTERN.test(conversationId))
  )
    return null;
  return { roomId, conversationId };
}

export function targetKey(target) {
  return target.roomId ? `room:${target.roomId}` : `dm:${target.conversationId}`;
}

export function safeErrorCode(message) {
  if (typeof message !== "string") return "message_not_sent";
  return SAFE_ERRORS.find((code) => message.includes(code)) ?? "message_not_sent";
}

export function verifyGuestGatewayTicket(ticket, secret, nowSeconds, consumeNonce) {
  if (typeof ticket !== "string" || typeof secret !== "string" || secret.length < 32) return null;
  const parts = ticket.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const signingInput = `${parts[0]}.${parts[1]}`;
  let suppliedSignature;
  let claims;
  try {
    suppliedSignature = Buffer.from(parts[2], "base64url");
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const expectedSignature = createHmac("sha256", secret).update(signingInput).digest();
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  )
    return null;
  if (
    !claims ||
    claims.aud !== "yaarzo-chat-gateway" ||
    claims.iss !== "yaarzo-app" ||
    claims.typ !== "guest" ||
    typeof claims.sub !== "string" ||
    !UUID_PATTERN.test(claims.sub) ||
    typeof claims.exp !== "number" ||
    typeof claims.iat !== "number" ||
    typeof claims.jti !== "string" ||
    !UUID_PATTERN.test(claims.jti) ||
    claims.exp <= nowSeconds ||
    claims.exp > nowSeconds + 60 ||
    claims.iat > nowSeconds + 5 ||
    claims.exp <= claims.iat
  )
    return null;
  if (!consumeNonce(claims.jti, claims.exp)) return null;
  return { guestId: claims.sub, expiresAt: claims.exp, nonce: claims.jti };
}

export async function authorizeTarget(admin, actor, target) {
  const { error } = await admin.rpc("chat_list_messages", {
    _room_id: target.roomId,
    _conversation_id: target.conversationId,
    _user_id: actor.userId,
    _guest_id: actor.guestId,
    _before_seq: null,
    _after_seq: null,
    _limit: 1,
  });
  return !error;
}

export async function filterAuthorizedRecipients(admin, recipients, getActor, getTarget) {
  const decisions = await Promise.all(
    recipients.map(async (recipient) => {
      const actor = getActor(recipient);
      const target = getTarget(recipient);
      if (!actor || !target) return { recipient, allowed: false };
      try {
        return { recipient, allowed: await authorizeTarget(admin, actor, target) };
      } catch {
        return { recipient, allowed: false };
      }
    }),
  );
  return {
    allowed: decisions.filter((decision) => decision.allowed).map((decision) => decision.recipient),
    denied: decisions.filter((decision) => !decision.allowed).map((decision) => decision.recipient),
  };
}

function toPersistedMessage(row) {
  if (!row || typeof row.id !== "string" || typeof row.client_message_id !== "string") return null;
  const sequence = Number(row.seq);
  if (!Number.isSafeInteger(sequence) || sequence < 0) return null;
  return {
    id: row.id,
    seq: sequence,
    senderUserId: row.sender_user_id ?? null,
    senderGuestId: row.sender_guest_id ?? null,
    senderName: row.sender_name,
    senderAvatarUrl: row.sender_avatar_url ?? null,
    body: row.deleted_at ? null : row.body,
    kind: row.kind,
    replyToId: row.reply_to_id ?? null,
    createdAt: row.created_at,
    editedAt: row.edited_at ?? null,
    deletedAt: row.deleted_at ?? null,
    clientMessageId: row.client_message_id,
    reactions: [],
  };
}

export async function persistChatMessage(admin, actor, command) {
  const target = parseTarget(command?.target);
  const clientMessageId = command?.clientMessageId;
  const body = command?.body;
  const replyToId = command?.replyToId ?? null;
  const attachmentPaths = command?.attachmentPaths ?? [];
  if (!target) return { ok: false, code: "invalid_target" };
  if (typeof clientMessageId !== "string" || !UUID_PATTERN.test(clientMessageId))
    return { ok: false, code: "invalid_client_message_id" };
  if (typeof body !== "string") return { ok: false, code: "invalid_message" };
  if (body.length > 2000) return { ok: false, code: "message_too_long" };
  if (replyToId !== null && (typeof replyToId !== "string" || !UUID_PATTERN.test(replyToId)))
    return { ok: false, code: "invalid_reply" };
  if (
    !Array.isArray(attachmentPaths) ||
    attachmentPaths.length > 4 ||
    attachmentPaths.some((path) => typeof path !== "string" || path.length > 200)
  )
    return { ok: false, code: "invalid_attachment" };
  if (actor.guestId && attachmentPaths.length) return { ok: false, code: "guests_cannot_attach" };

  const { data, error } = await admin.rpc("chat_send_message", {
    _room_id: target.roomId,
    _conversation_id: target.conversationId,
    _user_id: actor.userId,
    _guest_id: actor.guestId,
    _client_message_id: clientMessageId,
    _body: body,
    _reply_to_id: replyToId,
    _attachments: attachmentPaths.map((storage_path) => ({ storage_path })),
  });
  if (error) return { ok: false, code: safeErrorCode(error.message) };
  const message = toPersistedMessage(data);
  if (!message) return { ok: false, code: "message_not_sent" };
  return { ok: true, target, message };
}

export async function persistThenNotify(admin, actor, command, notify) {
  const result = await persistChatMessage(admin, actor, command);
  if (result.ok) {
    try {
      await notify(result);
    } catch {
      return { ...result, fanoutPending: true };
    }
  }
  return result;
}
