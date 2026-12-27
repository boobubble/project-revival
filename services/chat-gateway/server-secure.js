import { readConfiguration } from "./configuration.js";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { createClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";
import { createGuestDeliveryAdapter } from "./guest-delivery.js";
import { createDeliveryAdapter } from "./delivery.js";
import { createAccountVerifier } from "./authentication.js";
import { WebSocket, WebSocketServer } from "ws";
import {
  authorizeTarget,
  filterAuthorizedRecipients,
  parseTarget,
  persistThenNotify,
  safeErrorCode,
  targetKey,
  verifyGuestGatewayTicket,
} from "./protocol.js";

export function createChatGateway(options = {}) {
  const env = options.env ?? process.env;
  const config = readConfiguration(env, { ephemeralPort: Boolean(options.admin) });
  const PORT = config.port;
  const HOST = config.host;
  const SUPABASE_URL = config.url;
  const SUPABASE_SERVICE_ROLE_KEY = env["SUPABASE_SERVICE_ROLE_KEY"];
  const SUPABASE_PUBLISHABLE_KEY = env["SUPABASE_PUBLISHABLE_KEY"];
  const GUEST_TICKET_SECRET = env["CHAT_GATEWAY_TICKET_SECRET"];
  const ALLOWED_ORIGINS = config.origins;
  const log = (event) => options.logger?.({ event, service: "chat-gateway" });

  const admin =
    options.admin ??
    createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

  const verifyAccount =
    options.verifyAccount ??
    createAccountVerifier(SUPABASE_URL, admin.auth, undefined, config.authMode);
  const CHAT_PATH = config.path;
  const GUESTS_ENABLED =
    env.CHAT_GUESTS_ENABLED === "true" &&
    typeof GUEST_TICKET_SECRET === "string" &&
    GUEST_TICKET_SECRET.length >= 32;
  let shuttingDown = false;
  const verifiedAt = { authentication: null, room: null, dm: null, persistence: null, read: null };
  const MAX_CONNECTIONS_PER_IP = 5;
  const MAX_MESSAGE_SIZE = 16 * 1024;
  const MAX_MESSAGES_PER_WINDOW = 30;
  const RATE_WINDOW_MS = 10_000;
  const AUTH_TIMEOUT_MS = 5_000;
  const HEARTBEAT_MS = 30_000;
  const MAX_USED_GUEST_TICKETS = 10_000;

  const connectionsByIP = new Map();
  const connectionsByIdentity = new Map();
  const socketsByTarget = new Map();
  const usedGuestTickets = new Map();
  const publishedMessages = new Map();

  function getClientIP(request) {
    const peer = request.socket.remoteAddress;
    if (peer === "127.0.0.1" || peer === "::1" || peer === "::ffff:127.0.0.1") {
      const forwardedIP = request.headers["x-real-ip"];
      if (typeof forwardedIP === "string" && isIP(forwardedIP.trim())) return forwardedIP.trim();
    }
    return peer || "unknown";
  }

  function sendFrame(socket, frame) {
    if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 1024 * 1024) return false;
    try {
      socket.send(JSON.stringify(frame));
      if (
        (frame.type === "message_ack" || frame.type === "join_ack" || frame.type === "read_ack") &&
        frame.ok === false
      ) {
        const target = frame.target ?? socket.currentCommandTarget;
        socket.send(
          JSON.stringify({
            type: target?.conversationId ? "dm.error" : "room.error",
            target,
            requestId: frame.requestId,
            code: frame.code,
          }),
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  function addConnection(ip) {
    connectionsByIP.set(ip, (connectionsByIP.get(ip) ?? 0) + 1);
  }

  function removeConnection(ip) {
    const count = connectionsByIP.get(ip) ?? 0;
    if (count <= 1) connectionsByIP.delete(ip);
    else connectionsByIP.set(ip, count - 1);
  }

  function addIdentityConnection(socket) {
    const key = socket.actor.userId ? `u:${socket.actor.userId}` : `g:${socket.actor.guestId}`;
    socket.identityKey = key;
    if (!connectionsByIdentity.has(key)) connectionsByIdentity.set(key, new Set());
    connectionsByIdentity.get(key).add(socket);
  }

  function removeTarget(socket, key) {
    socket.targets.delete(key);
    const typing = socket.typing?.get(key);
    if (typing) {
      clearTimeout(typing);
      socket.typing.delete(key);
    }
    const subscribers = socketsByTarget.get(key);
    if (!subscribers) return;
    subscribers.delete(socket);
    if (subscribers.size === 0) socketsByTarget.delete(key);
  }

  function hasIdentityTarget(identityKey, key) {
    return [...(socketsByTarget.get(key) ?? [])].some(
      (socket) => socket.identityKey === identityKey,
    );
  }

  async function roomUsers(actor, target) {
    const users = [];
    if (actor.userId) {
      const { data, error } = await admin.rpc("chat_list_device_presence", {
        _room_id: target.roomId,
        _user_id: actor.userId,
      });
      if (error) throw new Error("presence_unavailable");
      users.push(...(data ?? []));
    }
    if (GUESTS_ENABLED) {
      const { data, error } = await admin.rpc("chat_guest_gateway_presence", {
        _room_id: target.roomId,
        _user_id: actor.userId,
        _guest_id: actor.guestId,
      });
      if (error) throw new Error("presence_unavailable");
      users.push(...(data ?? []).map((row) => ({ guest_id: row.guest_id })));
    }
    return users;
  }

  async function deliveryState(socket, target, ids) {
    if (!GUESTS_ENABLED) return socket.delivery.state(target, ids);
    const { data, error } = await admin.rpc("chat_guest_gateway_state", {
      _user_id: socket.actor.userId,
      _guest_id: socket.actor.guestId,
      _room_id: target.roomId,
      _conversation_id: target.conversationId,
      _message_ids: ids,
    });
    if (error) throw new Error("receipt_unavailable");
    return data ?? [];
  }

  async function leaveTargetWithPresence(socket, key) {
    const membership = socket.targets.get(key);
    if (!membership) return;
    const typing = socket.typing.has(key);
    removeTarget(socket, key);
    if (typing)
      await publishToTarget(
        key,
        {
          type: "typing",
          target: membership.target,
          userId: socket.actor.userId,
          guestId: socket.actor.guestId,
          active: false,
        },
        socket,
      );
    // A connection remains identity-online while its room lease becomes empty.
    await membership.delivery.lease(null, false);
    if (!membership.target.roomId || hasIdentityTarget(socket.identityKey, key)) return;
    const users = await roomUsers(socket.actor, membership.target);
    if (
      users.some((u) =>
        socket.actor.userId
          ? u.user_id === socket.actor.userId
          : u.guest_id === socket.actor.guestId,
      )
    )
      return;
    await publishToTarget(key, {
      type: "presence",
      scope: "room",
      target: membership.target,
      userId: socket.actor.userId,
      guestId: socket.actor.guestId,
      status: "offline",
    });
  }

  function removeAllTargets(socket) {
    for (const key of socket.targets.keys()) removeTarget(socket, key);
  }

  function subscribeTarget(socket, target, delivery) {
    if (socket.readyState !== WebSocket.OPEN) return false;
    const key = targetKey(target);
    if (!socket.targets.has(key) && socket.targets.size >= 8) return false;
    if (!socketsByTarget.has(key)) socketsByTarget.set(key, new Set());
    socketsByTarget.get(key).add(socket);
    socket.targets.set(key, { target, delivery });
    return true;
  }

  async function publishToTarget(key, event, excludedSocket = null) {
    const subscribers = new Set(socketsByTarget.get(key) ?? []);
    // DM delivery also reaches authorized participant devices viewing a different target.
    if (event.target?.conversationId) {
      const { data, error } = await admin
        .from("chat_conversation_members")
        .select("user_id")
        .eq("conversation_id", event.target.conversationId);
      if (error) throw new Error("fanout_unavailable");
      if (GUESTS_ENABLED) {
        const { data: guests, error: guestError } = await admin
          .from("chat_guest_conversation_members")
          .select("guest_session_id")
          .eq("conversation_id", event.target.conversationId);
        if (guestError) throw new Error("fanout_unavailable");
        for (const member of guests ?? [])
          for (const device of connectionsByIdentity.get(`g:${member.guest_session_id}`) ?? [])
            subscribers.add(device);
      }
      for (const member of data ?? []) {
        for (const device of connectionsByIdentity.get(`u:${member.user_id}`) ?? [])
          subscribers.add(device);
      }
    }
    const recipients = [...subscribers].filter(
      (recipient) =>
        recipient !== excludedSocket &&
        recipient.readyState === WebSocket.OPEN &&
        recipient.actor &&
        (recipient.targets.has(key) || Boolean(event.target?.conversationId)),
    );
    const { allowed, denied } = await filterAuthorizedRecipients(
      admin,
      recipients,
      (recipient) => recipient.actor,
      (recipient) => event.target ?? recipient.targets.get(key)?.target ?? null,
    );
    for (const recipient of denied) {
      removeTarget(recipient, key);
      sendFrame(recipient, { type: "error", code: "forbidden" });
    }
    let delivered = false;
    for (const recipient of allowed) {
      if (recipient.actor.guestId && !(await guestSession(recipient.actor.guestId))) {
        recipient.close(1008, "Session expired");
        continue;
      }
      if (event.userId && recipient.actor.userId && event.userId !== recipient.actor.userId) {
        const { data, error } = await admin
          .from("chat_user_blocks")
          .select("blocker_id")
          .or(
            `and(blocker_id.eq.${recipient.actor.userId},blocked_id.eq.${event.userId}),and(blocker_id.eq.${event.userId},blocked_id.eq.${recipient.actor.userId})`,
          )
          .limit(1);
        if (error || data?.length) continue;
      }
      const sent = sendFrame(recipient, event);
      const canonical =
        event.type === "message"
          ? event.target.roomId
            ? "room.message.created"
            : "dm.message.created"
          : event.type === "presence"
            ? `presence.${event.status}`
            : event.type === "typing"
              ? event.target.roomId
                ? "room.typing"
                : "dm.typing"
              : event.type === "read_receipt"
                ? event.target.roomId
                  ? "room.read.updated"
                  : "dm.message.read"
                : null;
      if (canonical) sendFrame(recipient, { ...event, type: canonical });
      if (sent && recipient.actor.userId !== event.userId) delivered = true;
    }
    return delivered;
  }

  function publishSafely(key, event, excludedSocket = null) {
    void publishToTarget(key, event, excludedSocket).catch(() => log("fanout_pending"));
  }

  function makeUserClient(accessToken) {
    if (options.makeUserClient) return options.makeUserClient(accessToken);
    return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
  }

  function consumeGuestNonce(jti, expiresAt) {
    const now = Math.floor(Date.now() / 1000);
    for (const [nonce, expiry] of usedGuestTickets) {
      if (expiry <= now) usedGuestTickets.delete(nonce);
    }
    if (usedGuestTickets.has(jti) || usedGuestTickets.size >= MAX_USED_GUEST_TICKETS) return false;
    usedGuestTickets.set(jti, expiresAt);
    return true;
  }

  async function guestSession(guestId, nonce = null, ticketExpiresAt = null) {
    const { data, error } = await admin.rpc("chat_guest_gateway_session", {
      _guest_id: guestId,
      _nonce: nonce,
      _ticket_expires_at: ticketExpiresAt,
    });
    if (
      error ||
      typeof data !== "string" ||
      !Number.isFinite(Date.parse(data)) ||
      Date.parse(data) <= Date.now()
    )
      return null;
    return Math.floor(Date.parse(data) / 1000);
  }

  function deliveryFor(socket, deviceId) {
    return socket.actor.guestId
      ? createGuestDeliveryAdapter(admin, socket.actor.guestId, deviceId)
      : createDeliveryAdapter(socket.userClient, deviceId);
  }

  async function authenticate(socket, frame) {
    if (socket.authInProgress) {
      socket.close(1008, "Authentication in progress");
      return;
    }
    socket.authInProgress = true;
    try {
      if (
        frame.type === "authenticate" &&
        typeof frame.token === "string" &&
        frame.token.length <= 8192
      ) {
        const verified = await verifyAccount(frame.token);
        // Read-only setup probes never create a device lease or mutate chat data.
        if (frame.diagnostic === true) {
          if (frame.diagnosticPing === true) {
            socket.diagnosticIdentity = verified.userId;
            socket.accessToken = frame.token;
            clearTimeout(socket.authTimeout);
            socket.expiryTimer = setTimeout(() => socket.close(1000, "Diagnostic timeout"), 10000);
          }
          sendFrame(socket, {
            type: "diagnostic_authenticated",
            userId: verified.userId,
            protocol: 3,
          });
          log("diagnostic_authenticated");
          if (frame.diagnosticPing !== true) socket.close(1000, "Diagnostic complete");
          return;
        }
        const payload = { sub: verified.userId };
        socket.expiresAt = verified.expiresAt;
        socket.accessToken = frame.token;
        if (socket.readyState !== WebSocket.OPEN) return;
        socket.actor = { userId: payload.sub, guestId: null };
        socket.userClient = makeUserClient(frame.token);
        socket.delivery = createDeliveryAdapter(socket.userClient, socket.connectionId);
        await socket.delivery.lease(null);
        if (socket.readyState !== WebSocket.OPEN) return;
        clearTimeout(socket.authTimeout);
        addIdentityConnection(socket);
        socket.expiryTimer = setTimeout(
          () => socket.close(1008, "Session expired"),
          Math.max(0, socket.expiresAt * 1000 - Date.now()),
        );
        verifiedAt.authentication = new Date().toISOString();
        sendFrame(socket, { type: "authenticated", userId: payload.sub });
        return;
      }

      if (
        GUESTS_ENABLED &&
        frame.type === "authenticate_guest" &&
        typeof frame.ticket === "string" &&
        frame.ticket.length <= 2048
      ) {
        const verified = verifyGuestGatewayTicket(
          frame.ticket,
          GUEST_TICKET_SECRET,
          Math.floor(Date.now() / 1000),
          consumeGuestNonce,
        );
        if (!verified) throw new Error("Invalid guest ticket");
        if (socket.readyState !== WebSocket.OPEN) return;
        const sessionExpiry = await guestSession(
          verified.guestId,
          verified.nonce,
          new Date(verified.expiresAt * 1000).toISOString(),
        );
        if (!sessionExpiry) throw new Error("Invalid guest session");
        socket.actor = { userId: null, guestId: verified.guestId };
        socket.delivery = deliveryFor(socket, socket.connectionId);
        await socket.delivery.lease(null);
        socket.expiresAt = sessionExpiry;
        socket.expiryTimer = setTimeout(
          () => socket.close(1008, "Session expired"),
          Math.max(0, sessionExpiry * 1000 - Date.now()),
        );
        clearTimeout(socket.authTimeout);
        addIdentityConnection(socket);
        sendFrame(socket, { type: "authenticated", guestId: verified.guestId });
        return;
      }
      throw new Error("Authentication required");
    } catch {
      sendFrame(socket, { type: "auth_error" });
      if (socket.readyState === WebSocket.OPEN) socket.close(1008, "Authentication failed");
    } finally {
      socket.authInProgress = false;
    }
  }

  async function handleJoin(socket, frame) {
    const requestId =
      typeof frame.requestId === "string" &&
      frame.requestId.length > 0 &&
      frame.requestId.length <= 80
        ? frame.requestId
        : null;
    const target = parseTarget(frame.target);
    if (!requestId || !target) {
      sendFrame(socket, {
        type: "join_ack",
        requestId,
        ok: false,
        code: target ? "invalid_request" : "invalid_target",
      });
      return;
    }
    let allowed = false;
    try {
      allowed = await authorizeTarget(admin, socket.actor, target);
    } catch {
      allowed = false;
    }
    if (!allowed) {
      sendFrame(socket, { type: "join_ack", requestId, ok: false, code: "forbidden" });
      return;
    }
    const key = targetKey(target);
    if (!socket.targets.has(key) && frame.retainTargets === true && socket.targets.size >= 8) {
      sendFrame(socket, { type: "join_ack", requestId, ok: false, code: "too_many_targets" });
      return;
    }
    // Existing clients switch targets. Explicit multi-room clients retain independent leases.
    if (frame.retainTargets !== true) {
      for (const joinedKey of socket.targets.keys()) {
        if (joinedKey !== key) await leaveTargetWithPresence(socket, joinedKey);
      }
    }
    let wasRoomOnline = false;
    if (target.roomId) {
      try {
        wasRoomOnline = (await roomUsers(socket.actor, target)).some((u) =>
          socket.actor.userId
            ? u.user_id === socket.actor.userId
            : u.guest_id === socket.actor.guestId,
        );
      } catch {
        sendFrame(socket, { type: "join_ack", requestId, ok: false, code: "presence_unavailable" });
        return;
      }
    }
    const delivery = socket.targets.get(key)?.delivery ?? deliveryFor(socket, crypto.randomUUID());
    let leaseReady = false;
    try {
      await delivery.lease(target);
      leaseReady = true;
    } catch {
      /* fail closed */
    }
    if (!leaseReady) {
      sendFrame(socket, { type: "join_ack", requestId, ok: false, code: "presence_unavailable" });
      return;
    }
    if (!subscribeTarget(socket, target, delivery)) {
      await delivery.lease(null, false);
      sendFrame(socket, { type: "join_ack", requestId, ok: false, code: "too_many_targets" });
      return;
    }
    sendFrame(socket, { type: "join_ack", requestId, ok: true, target });
    sendFrame(socket, { type: target.roomId ? "room.joined" : "dm.joined", target });
    // Scoped snapshot only, no globally visible user directory.
    if (target.roomId && socket.actor.userId) {
      const snapshot = await roomUsers(socket.actor, target);
      const users = snapshot.flatMap((u) => (u.user_id ? [u.user_id] : []));
      const visible = [];
      for (const id of users) {
        if (id === socket.actor.userId) {
          visible.push(id);
          continue;
        }
        const { data, error } = await admin
          .from("chat_user_blocks")
          .select("blocker_id")
          .or(
            `and(blocker_id.eq.${socket.actor.userId},blocked_id.eq.${id}),and(blocker_id.eq.${id},blocked_id.eq.${socket.actor.userId})`,
          )
          .limit(1);
        if (!error && !data?.length) visible.push(id);
      }
      sendFrame(socket, {
        type: "presence.snapshot",
        target,
        userIds: visible,
        guestIds: snapshot.flatMap((u) => (u.guest_id ? [u.guest_id] : [])),
      });
    }
    // Reconnect replay is a bounded canonical-history hint. Client fetches the actual rows.
    const { data: replay, error: replayError } = await admin.rpc("chat_list_messages", {
      _room_id: target.roomId,
      _conversation_id: target.conversationId,
      _user_id: socket.actor.userId,
      _guest_id: socket.actor.guestId,
      _before_seq: null,
      _after_seq: null,
      _limit: 100,
    });
    if (!replayError)
      for (const row of replay ?? [])
        sendFrame(socket, {
          type: "message",
          target,
          messageId: row.id,
          seq: Number(row.seq),
          replay: true,
        });
    if (target.roomId && !wasRoomOnline) {
      publishSafely(key, {
        type: "presence",
        target,
        userId: socket.actor.userId,
        guestId: socket.actor.guestId,
        status: "online",
      });
    }
  }

  async function handleSend(socket, frame) {
    const requestId =
      typeof frame.requestId === "string" && frame.requestId.length <= 80 ? frame.requestId : null;
    if (!requestId) {
      sendFrame(socket, {
        type: "message_ack",
        requestId: null,
        ok: false,
        code: "invalid_request",
      });
      return;
    }
    const target = parseTarget(frame.target);
    if (!target || !socket.targets.has(targetKey(target))) {
      sendFrame(socket, { type: "message_ack", requestId, ok: false, code: "forbidden" });
      return;
    }
    const command = {
      target: frame.target,
      clientMessageId: frame.clientMessageId,
      body: frame.body,
      replyToId: frame.replyToId ?? null,
      attachmentPaths: frame.attachmentPaths ?? [],
    };
    const result = await persistThenNotify(admin, socket.actor, command, async (persisted) => {
      const now = Date.now();
      for (const [id, expiry] of publishedMessages) if (expiry < now) publishedMessages.delete(id);
      if (publishedMessages.has(persisted.message.id)) return;
      if (publishedMessages.size >= 4096)
        publishedMessages.delete(publishedMessages.keys().next().value);
      publishedMessages.set(persisted.message.id, now + 300_000);
      const event = {
        type: "message",
        userId: socket.actor.userId,
        guestId: socket.actor.guestId,
        target: persisted.target,
        messageId: persisted.message.id,
        seq: persisted.message.seq,
      };
      try {
        await publishToTarget(targetKey(persisted.target), event, socket);
      } catch {
        publishedMessages.delete(persisted.message.id);
        throw new Error("fanout_pending");
      }
    });
    if (!result.ok) {
      sendFrame(socket, { type: "message_ack", requestId, ok: false, code: result.code });
      return;
    }
    const now = new Date().toISOString();
    verifiedAt.persistence = now;
    verifiedAt[result.target.roomId ? "room" : "dm"] = now;
    sendFrame(socket, {
      type: "message_ack",
      requestId,
      ok: true,
      state: "server_accepted",
      persisted: true,
      fanoutPending: Boolean(result.fanoutPending),
      message: result.message,
    });
  }

  async function handleReceived(socket, frame) {
    const ids = frame.messageIds;
    const target = parseTarget(frame.target);
    const valid =
      target &&
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= 100 &&
      ids.every((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));
    if (!valid || !(await authorizeTarget(admin, socket.actor, target))) {
      sendFrame(socket, {
        type: "delivery_ack",
        requestId: frame.requestId,
        ok: false,
        code: "forbidden",
      });
      return;
    }
    // SQL validates recipient, target visibility and blocks atomically. Bind every ID to target too.
    const { data: rows, error } = await admin
      .from("chat_messages")
      .select("id,room_id,conversation_id,sender_user_id,sender_guest_id")
      .in("id", ids);
    if (
      error ||
      rows?.length !== new Set(ids).size ||
      rows.some((r) => r.room_id !== target.roomId || r.conversation_id !== target.conversationId)
    ) {
      sendFrame(socket, {
        type: "delivery_ack",
        requestId: frame.requestId,
        ok: false,
        code: "forbidden",
      });
      return;
    }
    try {
      await socket.delivery.received(ids, target);
    } catch {
      sendFrame(socket, {
        type: "delivery_ack",
        requestId: frame.requestId,
        ok: false,
        code: "receipt_unavailable",
      });
      return;
    }
    sendFrame(socket, { type: "delivery_ack", requestId: frame.requestId, ok: true });
    // Once committed, notification failure cannot downgrade the receipt acknowledgment.
    try {
      for (const sender of new Set(
        rows.map((r) => (r.sender_user_id ? `u:${r.sender_user_id}` : `g:${r.sender_guest_id}`)),
      )) {
        for (const device of connectionsByIdentity.get(sender) ?? []) {
          if (!(await authorizeTarget(admin, device.actor, target))) continue;
          const state = await deliveryState(device, target, ids);
          sendFrame(device, { type: "delivery_state", target, receipts: state });
        }
      }
    } catch {
      /* Periodic durable snapshot repairs missed notifications. */
    }
  }

  async function handleDeliveryState(socket, frame) {
    const target = parseTarget(frame.target);
    const ids = frame.messageIds;
    if (
      !target ||
      !Array.isArray(ids) ||
      ids.length > 100 ||
      !ids.every((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id))
    )
      return;
    try {
      sendFrame(socket, {
        type: "delivery_state",
        target,
        receipts: await deliveryState(socket, target, ids),
      });
    } catch {
      sendFrame(socket, { type: "delivery_error", code: "receipt_unavailable" });
    }
  }

  async function handleTyping(socket, frame) {
    if (!socket.actor.userId) return;
    const target = parseTarget(frame.target);
    if (!target) return;
    const key = targetKey(target);
    if (!socket.targets.has(key)) return;
    try {
      const { data, error } = await socket.userClient.rpc("chat_can_send_typing", { _topic: key });
      if (error || data !== true) return;
    } catch {
      return;
    }
    const active = frame.active !== false;
    clearTimeout(socket.typing.get(key));
    socket.typing.delete(key);
    if (active)
      socket.typing.set(
        key,
        setTimeout(() => {
          socket.typing.delete(key);
          publishSafely(
            key,
            { type: "typing", target, userId: socket.actor?.userId, active: false },
            socket,
          );
        }, options.typingTimeoutMs ?? 5000),
      );
    publishSafely(
      key,
      {
        type: "typing",
        target,
        userId: socket.actor.userId,
        guestId: socket.actor.guestId,
        active,
      },
      socket,
    );
  }

  async function handleRead(socket, frame) {
    const requestId = typeof frame.requestId === "string" ? frame.requestId : null;
    const target = parseTarget(frame.target);
    const seq = frame.seq;
    if (
      !requestId ||
      !target ||
      !Number.isSafeInteger(seq) ||
      seq < 0 ||
      (!socket.actor.userId && !socket.actor.guestId)
    ) {
      sendFrame(socket, { type: "read_ack", requestId, ok: false, code: "forbidden" });
      return;
    }
    if (
      !socket.targets.has(targetKey(target)) ||
      !(await authorizeTarget(admin, socket.actor, target))
    ) {
      sendFrame(socket, { type: "read_ack", requestId, ok: false, code: "forbidden" });
      return;
    }
    // Reject forged future/cross-target sequences before advancing durable read state.
    const { data: rows, error: lookupError } = await admin.rpc("chat_list_messages", {
      _room_id: target.roomId,
      _conversation_id: target.conversationId,
      _user_id: socket.actor.userId,
      _guest_id: socket.actor.guestId,
      _before_seq: null,
      _after_seq: seq - 1,
      _limit: 1,
    });
    if (seq > 0 && (lookupError || !rows?.some((row) => Number(row.seq) === seq))) {
      sendFrame(socket, { type: "read_ack", requestId, ok: false, code: "invalid_sequence" });
      return;
    }
    if (socket.actor.guestId && !target.conversationId) {
      sendFrame(socket, { type: "read_ack", requestId, ok: false, code: "forbidden" });
      return;
    }
    const { error } = await admin.rpc(
      socket.actor.guestId ? "chat_mark_read_guest" : "chat_mark_read",
      {
        ...(socket.actor.guestId
          ? { _guest_id: socket.actor.guestId }
          : { _user_id: socket.actor.userId, _room_id: target.roomId }),
        _conversation_id: target.conversationId,
        _seq: seq,
      },
    );
    if (error) {
      sendFrame(socket, {
        type: "read_ack",
        requestId,
        ok: false,
        code: safeErrorCode(error.message),
      });
      return;
    }
    verifiedAt.read = new Date().toISOString();
    sendFrame(socket, { type: "read_ack", requestId, ok: true });
    publishSafely(
      targetKey(target),
      {
        type: "read_receipt",
        target,
        userId: socket.actor.userId,
        guestId: socket.actor.guestId,
        seq,
      },
      socket,
    );
  }

  async function handleMutation(socket, frame) {
    // Socket self-deletion is never moderation, even for a staff account.
    if (frame.type === "room.message.delete") {
      sendFrame(socket, {
        type: "room.error",
        requestId: frame.requestId,
        code: "message_deletion_disabled",
      });
      return;
    }
    const target = parseTarget(frame.target);
    const requestId =
      typeof frame.requestId === "string" && frame.requestId.length <= 80 ? frame.requestId : null;
    if (
      !target ||
      !socket.targets.has(targetKey(target)) ||
      typeof frame.messageId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(frame.messageId) ||
      !(await authorizeTarget(admin, socket.actor, target))
    ) {
      sendFrame(socket, { type: "room.error", requestId, code: "forbidden" });
      return;
    }
    const { data: row, error: lookupError } = await admin
      .from("chat_messages")
      .select("room_id,conversation_id")
      .eq("id", frame.messageId)
      .maybeSingle();
    if (
      lookupError ||
      !row ||
      row.room_id !== target.roomId ||
      row.conversation_id !== target.conversationId
    ) {
      sendFrame(socket, { type: "room.error", requestId, code: "forbidden" });
      return;
    }
    const editing = frame.type === "room.message.edit";
    if (
      editing &&
      (typeof frame.body !== "string" || !frame.body.trim() || frame.body.length > 2000)
    ) {
      sendFrame(socket, { type: "room.error", requestId, code: "invalid_message" });
      return;
    }
    const { error } = await admin.rpc(editing ? "chat_edit_message" : "chat_delete_message", {
      _user_id: socket.actor.userId,
      _guest_id: socket.actor.guestId,
      _message_id: frame.messageId,
      ...(editing ? { _body: frame.body } : {}),
    });
    if (error) {
      sendFrame(socket, { type: "room.error", requestId, code: safeErrorCode(error.message) });
      return;
    }
    await publishToTarget(targetKey(target), {
      type: editing ? "room.message.updated" : "room.message.deleted",
      target,
      messageId: frame.messageId,
      userId: socket.actor.userId,
      guestId: socket.actor.guestId,
    });
  }

  async function handleFrame(socket, frame) {
    if (socket.diagnosticIdentity) {
      if (frame.type !== "ping" || typeof frame.nonce !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(frame.nonce)) {
        socket.close(1008, "Diagnostic ping only");
        return;
      }
      try {
        const verified = await verifyAccount(socket.accessToken);
        if (verified.userId !== socket.diagnosticIdentity) throw new Error("Session changed");
        sendFrame(socket, { type: "pong", nonce: frame.nonce, serverTime: new Date().toISOString() });
        socket.close(1000, "Diagnostic complete");
      } catch {
        socket.close(1008, "Session expired");
      }
      return;
    }
    if (!socket.actor) return authenticate(socket, frame);
    if (socket.expiresAt * 1000 <= Date.now()) {
      socket.close(1008, "Session expired");
      return;
    }
    if (socket.actor.guestId && !(await guestSession(socket.actor.guestId))) {
      socket.close(1008, "Session expired");
      return;
    }
    if (socket.actor.userId) {
      try {
        const verified = await verifyAccount(socket.accessToken);
        if (verified.userId !== socket.actor.userId || verified.expiresAt * 1000 <= Date.now())
          throw new Error("Session changed");
      } catch {
        socket.close(1008, "Session expired");
        return;
      }
    }
    socket.currentCommandTarget = parseTarget(frame.target);
    const aliases = {
      "room.join": "join",
      "dm.join": "join",
      "room.leave": "leave",
      "dm.leave": "leave",
      "room.message": "send_message",
      "dm.send": "send_message",
      "room.read": "mark_read",
      "dm.message.read": "mark_read",
      "room.typing.start": "typing",
      "dm.typing.start": "typing",
      "room.typing.stop": "typing",
      "dm.typing.stop": "typing",
    };
    if (frame.type.endsWith(".stop")) frame.active = false;
    frame.type = aliases[frame.type] ?? frame.type;
    switch (frame.type) {
      case "room.message.edit":
      case "room.message.delete":
        await handleMutation(socket, frame);
        break;
      case "ping":
        sendFrame(socket, { type: "pong" });
        break;
      case "join":
        await handleJoin(socket, frame);
        break;
      case "leave": {
        const target = parseTarget(frame.target);
        if (target) {
          await leaveTargetWithPresence(socket, targetKey(target));
          sendFrame(socket, { type: target.roomId ? "room.left" : "dm.left", target });
        }
        break;
      }
      case "send_message":
        await handleSend(socket, frame);
        break;
      case "typing":
        await handleTyping(socket, frame);
        break;
      case "device_received":
        await handleReceived(socket, frame);
        break;
      case "get_delivery_state":
        await handleDeliveryState(socket, frame);
        break;
      case "mark_read":
        await handleRead(socket, frame);
        break;
      default:
        sendFrame(socket, { type: "error", code: "unsupported_event" });
    }
  }

  function parseFrame(data) {
    try {
      const value = JSON.parse(data.toString());
      if (!value || typeof value !== "object" || Array.isArray(value)) return null;
      return value;
    } catch {
      return null;
    }
  }

  const httpServer = createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(
        JSON.stringify({
          status: shuttingDown ? "stopping" : "ok",
          service: "chat-gateway",
          protocol: 3,
        }),
      );
      return;
    }
    if (request.method === "GET" && request.url === "/ready") {
      try {
        const { data: dependencies, error } = await admin.rpc("chat_gateway_dependencies");
        const unavailable = Boolean(error) || dependencies !== true;
        response.writeHead(unavailable || shuttingDown ? 503 : 200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        response.end(
          JSON.stringify({
            service: "chat-gateway",
            ready: !unavailable && !shuttingDown,
            protocol: 3,
            acceptanceVerified: false,
            guestsEnabled: Boolean(GUESTS_ENABLED),
          }),
        );
      } catch {
        response.writeHead(503);
        response.end('{"ready":false,"acceptanceVerified":false}');
      }
      return;
    }
    response.writeHead(404);
    response.end("Not Found");
  });

  const webSocketServer = new WebSocketServer({
    server: httpServer,
    maxPayload: MAX_MESSAGE_SIZE,
    perMessageDeflate: false,
    verifyClient: (info, callback) => {
      if (shuttingDown) {
        callback(false, 503, "Gateway shutting down");
        return;
      }
      const origin = info.origin;
      if (
        !ALLOWED_ORIGINS.has(origin) ||
        ![CHAT_PATH, `${CHAT_PATH}/`, "/secure-test", "/secure-test/"].includes(info.req.url)
      ) {
        callback(false, 403, "Origin or path not allowed");
        return;
      }
      const ip = getClientIP(info.req);
      if ((connectionsByIP.get(ip) ?? 0) >= MAX_CONNECTIONS_PER_IP) {
        callback(false, 429, "Connection limit exceeded");
        return;
      }
      callback(true);
    },
  });

  webSocketServer.on("connection", (socket, request) => {
    const ip = getClientIP(request);
    addConnection(ip);
    socket.actor = null;
    socket.userClient = null;
    socket.identityKey = null;
    socket.targets = new Map();
    socket.typing = new Map();
    socket.connectionId = crypto.randomUUID();
    socket.lastActivity = Date.now();
    socket.queue = Promise.resolve();
    socket.authInProgress = false;
    socket.isAlive = true;
    socket.messageCount = 0;
    socket.windowStart = Date.now();
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearTimeout(socket.authTimeout);
      clearTimeout(socket.expiryTimer);
      for (const [key] of socket.typing) {
        const target = socket.targets.get(key)?.target;
        if (target)
          publishSafely(
            key,
            { type: "typing", target, userId: socket.actor?.userId, active: false },
            socket,
          );
      }
      removeConnection(ip);
      const actor = socket.actor;
      const identityKey = socket.identityKey;
      const memberships = [...socket.targets.values()];
      const roomTargets = memberships.map((m) => m.target).filter((t) => t.roomId);
      removeAllTargets(socket);
      if (identityKey) {
        const devices = connectionsByIdentity.get(identityKey);
        devices?.delete(socket);
        if (devices?.size === 0) connectionsByIdentity.delete(identityKey);
      }
      if (actor && socket.delivery) {
        void socket.queue
          .finally(async () => {
            try {
              await socket.delivery.lease(null, false);
              for (const membership of memberships) await membership.delivery.lease(null, false);
              for (const target of roomTargets) {
                if (hasIdentityTarget(identityKey, targetKey(target))) continue;
                const users = await roomUsers(actor, target);
                if (
                  users.some((u) =>
                    actor.userId ? u.user_id === actor.userId : u.guest_id === actor.guestId,
                  )
                )
                  continue;
                await publishToTarget(targetKey(target), {
                  type: "presence",
                  scope: "room",
                  target,
                  userId: actor.userId,
                  guestId: actor.guestId,
                  status: "offline",
                });
              }
            } catch {
              /* No false offline: expired lease is the recovery path. */
            }
          })
          .catch(() => undefined);
      }
    };

    socket.authTimeout = setTimeout(() => {
      if (!socket.actor) socket.close(1008, "Authentication timeout");
    }, AUTH_TIMEOUT_MS);

    socket.on("pong", () => {
      socket.isAlive = true;
    });

    socket.on("message", (data) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (now - socket.windowStart >= RATE_WINDOW_MS) {
        socket.windowStart = now;
        socket.messageCount = 0;
      }
      socket.messageCount += 1;
      if (socket.messageCount > MAX_MESSAGES_PER_WINDOW) {
        log("rate_limit_exceeded");
        socket.close(1008, "Rate limit exceeded");
        return;
      }
      const frame = parseFrame(data);
      if (!frame || typeof frame.type !== "string") {
        socket.close(1007, "Invalid JSON");
        return;
      }
      socket.lastActivity = now;
      socket.queue = socket.queue
        .then(() => socket.readyState === WebSocket.OPEN && handleFrame(socket, frame))
        .catch(() => {
          sendFrame(socket, { type: "error", code: "gateway_unavailable" });
        });
    });

    socket.on("close", cleanup);
    socket.on("error", () => cleanup());
  });

  const heartbeat = setInterval(() => {
    for (const socket of webSocketServer.clients) {
      if (socket.isAlive === false) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
      if (socket.actor?.guestId) {
        socket.queue = socket.queue
          .then(async () => {
            if (!(await guestSession(socket.actor.guestId))) throw new Error("expired");
            await socket.delivery.lease(null);
            for (const membership of socket.targets.values())
              await membership.delivery.lease(membership.target);
          })
          .catch(() => socket.close(1013, "Guest session or presence unavailable"));
      }
      if (socket.actor?.userId && socket.accessToken) {
        socket.queue = socket.queue
          .then(async () => {
            if (socket.readyState !== WebSocket.OPEN) return;
            await verifyAccount(socket.accessToken);
            if (socket.readyState !== WebSocket.OPEN) return;
            await socket.delivery.lease(null);
            for (const membership of socket.targets.values()) {
              if (socket.readyState !== WebSocket.OPEN) return;
              await membership.delivery.lease(membership.target);
            }
          })
          .catch(() => socket.close(1013, "Session or presence unavailable"));
      }
    }
  }, options.heartbeatMs ?? HEARTBEAT_MS);
  heartbeat.unref();

  const close = async () => {
    shuttingDown = true;
    log("gateway_stopping");
    clearInterval(heartbeat);
    for (const socket of webSocketServer.clients) socket.close(1001, "Server shutting down");
    const deadline = setTimeout(() => {
      for (const socket of webSocketServer.clients) socket.terminate();
    }, 3000);
    await new Promise((resolve) => httpServer.close(resolve));
    clearTimeout(deadline);
    webSocketServer.close();
  };
  return {
    httpServer,
    webSocketServer,
    verifiedAt,
    close,
    listen: () =>
      new Promise((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(PORT, HOST, () => {
          log("gateway_started");
          resolve(httpServer.address());
        });
      }),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gateway = createChatGateway({ logger: (entry) => console.log(JSON.stringify(entry)) });
  await gateway.listen();
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void gateway.close());
}
