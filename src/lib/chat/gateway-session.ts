export type GatewayIdentity = { kind: "user" | "guest"; id: string };
export type GatewayTarget = { roomId: string | null; conversationId: string | null };

export type GatewayCredential =
  | { kind: "user"; userId: string; accessToken: string }
  | { kind: "guest"; guestId: string; ticket: string };

export type GatewayPersistedMessage = {
  id: string;
  seq: number;
  senderUserId: string | null;
  senderGuestId: string | null;
  senderName: string;
  senderAvatarUrl: string | null;
  body: string | null;
  kind: string;
  replyToId: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  clientMessageId: string;
  reactions: [];
};

export type GatewaySendResult =
  { ok: true; message: GatewayPersistedMessage } | { ok: false; code: string };

export type GatewayReadInput = { target: GatewayTarget; seq: number };

type SessionDependencies = {
  identity: GatewayIdentity;
  readCredential: () => Promise<GatewayCredential | null>;
  createSocket: (endpoint: string) => WebSocket;
  endpoint: string;
  onState: (state: ChatGatewayConnectionState) => void;
  onFrame: (frame: Record<string, unknown>) => void;
  onAuthenticated?: () => void;
};

export type ChatGatewayStatus =
  "idle" | "connecting" | "authenticated" | "reconnecting" | "unavailable" | "error";

export type ChatGatewayConnectionState = {
  status: ChatGatewayStatus;
  reconnectAttempt: number;
};

export type ChatGatewaySession = {
  setTarget: (target: GatewayTarget | null) => void;
  sendMessage: (input: {
    target: GatewayTarget;
    clientMessageId: string;
    body: string;
    replyToId: string | null;
    attachmentPaths: string[];
  }) => Promise<GatewaySendResult>;
  markRead: (input: GatewayReadInput) => Promise<boolean>;
  acknowledgeReceived: (target: GatewayTarget, messageIds: string[]) => Promise<boolean>;
  requestDeliveryState: (target: GatewayTarget, messageIds: string[]) => void;
  sendTyping: (active?: boolean) => void;
  reconnectNow: () => void;
  stop: () => void;
};

const AUTH_RESPONSE_TIMEOUT_MS = 5_000;
const ACK_TIMEOUT_MS = 10_000;
// The browser has no built-in timeout for the WebSocket handshake, so a dead
// gateway host can hold a socket "pending" for ~40s and stall first paint.
const CONNECT_TIMEOUT_MS = 10_000;
const RECONNECT_BASE_DELAY_MS = 1_000;
const RECONNECT_MAX_DELAY_MS = 30_000;

type PendingAck = {
  resolve: (result: GatewaySendResult) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type PendingRead = {
  resolve: (ok: boolean) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

function parseFrame(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string" || raw.length > 16_384) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    return typeof record["type"] === "string" ? record : null;
  } catch {
    return null;
  }
}

function asPersistedMessage(value: unknown): GatewayPersistedMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record["id"] !== "string" ||
    typeof record["seq"] !== "number" ||
    !Number.isSafeInteger(record["seq"]) ||
    typeof record["senderName"] !== "string" ||
    typeof record["kind"] !== "string" ||
    typeof record["createdAt"] !== "string" ||
    typeof record["clientMessageId"] !== "string"
  )
    return null;
  return {
    id: record["id"],
    seq: record["seq"],
    senderUserId: typeof record["senderUserId"] === "string" ? record["senderUserId"] : null,
    senderGuestId: typeof record["senderGuestId"] === "string" ? record["senderGuestId"] : null,
    senderName: record["senderName"],
    senderAvatarUrl:
      typeof record["senderAvatarUrl"] === "string" ? record["senderAvatarUrl"] : null,
    body: typeof record["body"] === "string" ? record["body"] : null,
    kind: record["kind"],
    replyToId: typeof record["replyToId"] === "string" ? record["replyToId"] : null,
    createdAt: record["createdAt"],
    editedAt: typeof record["editedAt"] === "string" ? record["editedAt"] : null,
    deletedAt: typeof record["deletedAt"] === "string" ? record["deletedAt"] : null,
    clientMessageId: record["clientMessageId"],
    reactions: [],
  };
}

function sameTarget(left: GatewayTarget | null, right: GatewayTarget | null): boolean {
  return Boolean(
    left && right && left.roomId === right.roomId && left.conversationId === right.conversationId,
  );
}

function identityMatches(identity: GatewayIdentity, credential: GatewayCredential | null): boolean {
  return Boolean(
    credential &&
    credential.kind === identity.kind &&
    (credential.kind === "user"
      ? credential.userId === identity.id && Boolean(credential.accessToken)
      : credential.guestId === identity.id && Boolean(credential.ticket)),
  );
}

function requestId(): string {
  return crypto.randomUUID();
}

export function startChatGatewaySession(deps: SessionDependencies): ChatGatewaySession {
  let active = true;
  let socket: WebSocket | null = null;
  let ready = false;
  let authTimer: ReturnType<typeof setTimeout> | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;
  let desiredTarget: GatewayTarget | null = null;
  let joiningTarget: GatewayTarget | null = null;
  let joiningRequestId: string | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastFrameAt = Date.now();
  let joinedTarget: GatewayTarget | null = null;
  const pending = new Map<string, PendingAck>();
  const pendingReads = new Map<string, PendingRead>();
  const pendingDelivery = new Map<string, PendingRead>();
  const confirmedReceipts = new Set<string>();

  const publish = (status: ChatGatewayStatus) => {
    if (active) deps.onState({ status, reconnectAttempt });
  };

  const clearAuthTimer = () => {
    if (authTimer !== null) clearTimeout(authTimer);
    authTimer = null;
  };

  const clearConnectTimer = () => {
    if (connectTimer !== null) clearTimeout(connectTimer);
    connectTimer = null;
  };

  const rejectPending = () => {
    for (const [id, request] of pending) {
      clearTimeout(request.timer);
      request.reject(new Error("Gateway connection closed."));
      pending.delete(id);
    }
    for (const [id, request] of [...pendingReads, ...pendingDelivery]) {
      clearTimeout(request.timer);
      request.reject(new Error("Gateway connection closed."));
      pendingReads.delete(id);
      pendingDelivery.delete(id);
    }
  };

  const releaseSocket = (close: boolean) => {
    const current = socket;
    socket = null;
    clearConnectTimer();
    if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (!current) return;
    current.onopen = null;
    current.onmessage = null;
    current.onerror = null;
    current.onclose = null;
    if (close && current.readyState < 2) {
      try {
        current.close(1000);
      } catch {
        // Cleanup is best-effort; do not expose connection details.
      }
    }
  };

  const finish = (status: "idle" | "error") => {
    if (!active) return;
    publish(status);
    active = false;
    ready = false;
    clearAuthTimer();
    if (reconnectTimer !== null) clearTimeout(reconnectTimer);
    reconnectTimer = null;
    rejectPending();
    releaseSocket(true);
  };

  const write = (frame: Record<string, unknown>) => {
    if (!active || !ready || !socket || socket.readyState !== 1) return false;
    try {
      socket.send(JSON.stringify(frame));
      return true;
    } catch {
      return false;
    }
  };

  const joinDesiredTarget = () => {
    if (
      !desiredTarget ||
      sameTarget(desiredTarget, joinedTarget) ||
      sameTarget(desiredTarget, joiningTarget)
    )
      return;
    if (joinedTarget) write({ type: "leave", target: joinedTarget });
    joiningTarget = desiredTarget;
    joiningRequestId = requestId();
    if (!write({ type: "join", requestId: joiningRequestId, target: desiredTarget })) {
      joiningTarget = null;
      joiningRequestId = null;
    }
  };

  const scheduleReconnect = () => {
    if (!active || reconnectTimer !== null) return;
    clearAuthTimer();
    ready = false;
    joinedTarget = null;
    joiningTarget = null;
    joiningRequestId = null;
    rejectPending();
    releaseSocket(true);
    reconnectAttempt += 1;
    publish("reconnecting");
    const exponent = Math.min(reconnectAttempt - 1, 5);
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** exponent, RECONNECT_MAX_DELAY_MS);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connect();
    }, delay);
  };

  const connect = async () => {
    if (!active) return;
    publish(reconnectAttempt > 0 ? "reconnecting" : "connecting");
    let credential: GatewayCredential | null;
    try {
      credential = await deps.readCredential();
    } catch {
      finish("error");
      return;
    }
    if (!active) return;
    if (!identityMatches(deps.identity, credential)) {
      finish("idle");
      return;
    }

    let current: WebSocket;
    try {
      current = deps.createSocket(deps.endpoint);
    } catch {
      scheduleReconnect();
      return;
    }
    socket = current;
    let authenticationSent = false;
    const isCurrent = () => active && socket === current;

    // A dead gateway host can hold the handshake "pending" for tens of seconds
    // (the browser has no native connect timeout). Give up and retry on our own
    // backoff cadence instead of stalling first paint.
    clearConnectTimer();
    connectTimer = setTimeout(() => {
      if (isCurrent() && current.readyState < 2) scheduleReconnect();
    }, CONNECT_TIMEOUT_MS);

    current.onopen = () => {
      clearConnectTimer();
      void (async () => {
        let latest: GatewayCredential | null;
        try {
          latest = await deps.readCredential();
        } catch {
          if (isCurrent()) finish("error");
          return;
        }
        if (!isCurrent()) return;
        if (!identityMatches(deps.identity, latest)) {
          finish("idle");
          return;
        }
        if (current.readyState !== 1) {
          scheduleReconnect();
          return;
        }
        const authFrame =
          latest?.kind === "user"
            ? { type: "authenticate", token: latest.accessToken }
            : { type: "authenticate_guest", ticket: latest?.ticket };
        try {
          current.send(JSON.stringify(authFrame));
          authenticationSent = true;
          authTimer = setTimeout(() => {
            if (isCurrent()) scheduleReconnect();
          }, AUTH_RESPONSE_TIMEOUT_MS);
        } catch {
          scheduleReconnect();
        }
      })();
    };

    current.onmessage = (event: MessageEvent<unknown>) => {
      if (!isCurrent()) return;
      const frame = parseFrame(event.data);
      if (!frame) {
        scheduleReconnect();
        return;
      }
      lastFrameAt = Date.now();
      if (frame["type"] === "auth_error") {
        scheduleReconnect();
        return;
      }
      if (frame["type"] === "join_ack") {
        // Only the latest join can settle the pending target. Old acknowledgments
        // must not clear a newer join or make a closed DM active again.
        if (!joiningRequestId || frame["requestId"] !== joiningRequestId) return;
        const value = frame["target"];
        if (frame["ok"] === true && value && typeof value === "object" && !Array.isArray(value)) {
          const record = value as Record<string, unknown>;
          const acknowledged = {
            roomId: typeof record["roomId"] === "string" ? record["roomId"] : null,
            conversationId:
              typeof record["conversationId"] === "string" ? record["conversationId"] : null,
          };
          if (sameTarget(acknowledged, desiredTarget)) joinedTarget = acknowledged;
        }
        joiningTarget = null;
        joiningRequestId = null;
        deps.onFrame(frame);
        return;
      }
      if (frame["type"] === "authenticated") {
        const expectedId = deps.identity.id;
        const actualId = deps.identity.kind === "user" ? frame["userId"] : frame["guestId"];
        if (!authenticationSent || actualId !== expectedId) {
          finish("error");
          return;
        }
        clearAuthTimer();
        ready = true;
        reconnectAttempt = 0;
        joinedTarget = null;
        joiningTarget = null;
        joiningRequestId = null;
        if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          if (Date.now() - lastFrameAt > 65_000) scheduleReconnect();
          else write({ type: "ping" });
        }, 25_000);
        publish("authenticated");
        joinDesiredTarget();
        deps.onAuthenticated?.();
        return;
      }
      if (frame["type"] === "message_ack" && typeof frame["requestId"] === "string") {
        const request = pending.get(frame["requestId"]);
        if (!request) return;
        clearTimeout(request.timer);
        pending.delete(frame["requestId"]);
        if (frame["ok"] === true) {
          const message = asPersistedMessage(frame["message"]);
          if (message) request.resolve({ ok: true, message });
          else request.reject(new Error("Gateway acknowledgment was invalid."));
        } else {
          request.resolve({
            ok: false,
            code: typeof frame["code"] === "string" ? frame["code"] : "message_not_sent",
          });
        }
        return;
      }
      if (frame["type"] === "delivery_ack" && typeof frame["requestId"] === "string") {
        const request = pendingDelivery.get(frame["requestId"]);
        if (!request) return;
        clearTimeout(request.timer);
        pendingDelivery.delete(frame["requestId"]);
        request.resolve(frame["ok"] === true);
        return;
      }
      if (frame["type"] === "read_ack" && typeof frame["requestId"] === "string") {
        const request = pendingReads.get(frame["requestId"]);
        if (!request) return;
        clearTimeout(request.timer);
        pendingReads.delete(frame["requestId"]);
        request.resolve(frame["ok"] === true);
        return;
      }
      deps.onFrame(frame);
    };

    current.onerror = () => {
      if (isCurrent()) scheduleReconnect();
    };
    current.onclose = () => {
      if (isCurrent()) scheduleReconnect();
    };
  };

  void connect();

  return {
    setTarget(target) {
      if (sameTarget(desiredTarget, target) || (!desiredTarget && !target)) return;
      const previous = joinedTarget ?? joiningTarget;
      desiredTarget = target;
      joiningTarget = null;
      joiningRequestId = null;
      if (!ready) return;
      if (previous) write({ type: "leave", target: previous });
      joinedTarget = null;
      joinDesiredTarget();
    },
    sendMessage(input) {
      if (!ready) return Promise.reject(new Error("Gateway is not connected."));
      const id = requestId();
      return new Promise<GatewaySendResult>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error("Gateway acknowledgment timed out."));
        }, ACK_TIMEOUT_MS);
        pending.set(id, { resolve, reject, timer });
        const sent = write({ type: "send_message", requestId: id, ...input });
        if (!sent) {
          clearTimeout(timer);
          pending.delete(id);
          reject(new Error("Gateway is not connected."));
        }
      });
    },
    markRead(input) {
      if (!ready || !Number.isSafeInteger(input.seq) || input.seq < 0)
        return Promise.reject(new Error("Gateway is not connected."));
      const id = requestId();
      return new Promise<boolean>((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingReads.delete(id);
          reject(new Error("Gateway read acknowledgment timed out."));
        }, ACK_TIMEOUT_MS);
        pendingReads.set(id, { resolve, reject, timer });
        if (!write({ type: "mark_read", requestId: id, ...input })) {
          clearTimeout(timer);
          pendingReads.delete(id);
          reject(new Error("Gateway is not connected."));
        }
      });
    },
    acknowledgeReceived(target, messageIds) {
      const key = (id: string) => JSON.stringify([target.roomId, target.conversationId, id]);
      messageIds = messageIds.filter((id) => !confirmedReceipts.has(key(id)));
      if (messageIds.length === 0) return Promise.resolve(true);
      if (!ready || messageIds.length === 0 || messageIds.length > 100)
        return Promise.resolve(false);
      const id = requestId();
      return new Promise<boolean>((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingDelivery.delete(id);
          resolve(false);
        }, ACK_TIMEOUT_MS);
        pendingDelivery.set(id, {
          resolve: (ok) => {
            if (ok)
              for (const messageId of messageIds) {
                if (confirmedReceipts.size >= 4096)
                  confirmedReceipts.delete(confirmedReceipts.values().next().value!);
                confirmedReceipts.add(key(messageId));
              }
            resolve(ok);
          },
          reject,
          timer,
        });
        if (!write({ type: "device_received", requestId: id, target, messageIds })) {
          clearTimeout(timer);
          pendingDelivery.delete(id);
          resolve(false);
        }
      });
    },
    requestDeliveryState(target, messageIds) {
      for (let i = 0; i < messageIds.length; i += 100)
        write({ type: "get_delivery_state", target, messageIds: messageIds.slice(i, i + 100) });
    },
    sendTyping(typingActive = true) {
      if (desiredTarget) write({ type: "typing", target: desiredTarget, active: typingActive });
    },
    reconnectNow() {
      if (!active) return;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      clearAuthTimer();
      ready = false;
      joinedTarget = null;
      joiningTarget = null;
      rejectPending();
      releaseSocket(true);
      void connect();
    },
    stop() {
      if (!active) return;
      active = false;
      ready = false;
      clearAuthTimer();
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      rejectPending();
      releaseSocket(true);
    },
  };
}
