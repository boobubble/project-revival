export const CHAT_GATEWAY_ENDPOINT =
  (import.meta.env["VITE_YAARZO_CHAT_GATEWAY_URL"] as string | undefined) ??
  (import.meta.env["VITE_YAARZO_INSTALLATION_MODE"] === "independent"
    ? ""
    : "wss://ws.yaarzo.com/secure-test");

export type ChatGatewayStatus =
  "idle" | "connecting" | "authenticated" | "reconnecting" | "unavailable" | "error";

export type ChatGatewayConnectionState = {
  status: ChatGatewayStatus;
  reconnectAttempt: number;
};

export const INITIAL_CHAT_GATEWAY_STATE: ChatGatewayConnectionState = {
  status: "idle",
  reconnectAttempt: 0,
};

type Session = { userId: string; accessToken: string } | null;

type ConnectionDependencies = {
  userId: string;
  endpoint?: string;
  timeoutMs?: number;
  reconnect?: boolean;
  readSession: () => Promise<Session>;
  createSocket: (endpoint: string) => WebSocket;
  onState: (state: ChatGatewayConnectionState) => void;
};

type GatewayFrame = { type: string; userId: string | null };

const AUTH_FAILURE_TYPES = new Set([
  "error",
  "auth_error",
  "unauthorized",
  "authentication_failed",
]);
const AUTH_RESPONSE_TIMEOUT_MS = 15_000;
// The browser has no built-in timeout for the WebSocket handshake, so a dead
// gateway host can hold a socket "pending" for ~40s and stall first paint.
// Give up on a not-yet-opened socket quickly and fall back to the normal retry.
const CONNECT_TIMEOUT_MS = 10_000;
const RECONNECT_BASE_DELAY_MS = 1_000;
const RECONNECT_MAX_DELAY_MS = 30_000;

function readGatewayFrame(raw: unknown): GatewayFrame | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const type = record["type"];
    const userId = record["userId"];
    if (typeof type !== "string" || !/^[a-zA-Z_]{1,48}$/.test(type)) return null;
    return { type, userId: typeof userId === "string" ? userId : null };
  } catch {
    return null;
  }
}

/** Opens an authenticated connection only; chat events remain on Supabase. */
export function startChatGatewayConnection(deps: ConnectionDependencies): () => void {
  let active = true;
  let socket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let authTimer: ReturnType<typeof setTimeout> | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;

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

  const releaseSocket = (close: boolean) => {
    const current = socket;
    socket = null;
    clearConnectTimer();
    if (!current) return;
    current.onopen = null;
    current.onmessage = null;
    current.onerror = null;
    current.onclose = null;
    if (close && current.readyState < 2) {
      try {
        current.close(1000);
      } catch {
        // Cleanup is best-effort; do not expose provider details.
      }
    }
  };

  const finish = (status: "idle" | "error") => {
    if (!active) return;
    publish(status);
    active = false;
    clearAuthTimer();
    if (reconnectTimer !== null) clearTimeout(reconnectTimer);
    reconnectTimer = null;
    releaseSocket(true);
  };

  const scheduleReconnect = () => {
    if (!active || reconnectTimer !== null) return;
    if (deps.reconnect === false) {
      finish("error");
      return;
    }
    clearAuthTimer();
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

    let session: Session;
    try {
      session = await deps.readSession();
    } catch {
      scheduleReconnect();
      return;
    }
    if (!active) return;
    if (!session?.accessToken || session.userId !== deps.userId) {
      finish("idle");
      return;
    }

    let current: WebSocket;
    try {
      current = deps.createSocket(deps.endpoint ?? CHAT_GATEWAY_ENDPOINT);
    } catch {
      scheduleReconnect();
      return;
    }
    socket = current;
    let authenticationSent = false;
    const isCurrent = () => active && socket === current;

    // A dead gateway host can hold the handshake "pending" for tens of seconds
    // (the browser has no native connect timeout). Give up and retry on our own
    // cadence instead of stalling first paint.
    clearConnectTimer();
    connectTimer = setTimeout(() => {
      if (isCurrent() && current.readyState < 2) scheduleReconnect();
    }, CONNECT_TIMEOUT_MS);

    current.onopen = () => {
      clearConnectTimer();
      void (async () => {
        let latest: Session;
        try {
          latest = await deps.readSession();
        } catch {
          if (isCurrent()) scheduleReconnect();
          return;
        }
        if (!isCurrent()) return;
        if (!latest?.accessToken || latest.userId !== deps.userId) {
          finish("idle");
          return;
        }
        if (current.readyState !== 1) {
          scheduleReconnect();
          return;
        }
        try {
          current.send(JSON.stringify({ type: "authenticate", token: latest.accessToken }));
          authenticationSent = true;
          authTimer = setTimeout(() => {
            if (isCurrent()) scheduleReconnect();
          }, deps.timeoutMs ?? AUTH_RESPONSE_TIMEOUT_MS);
        } catch {
          scheduleReconnect();
        }
      })();
    };

    current.onmessage = (event: MessageEvent<unknown>) => {
      if (!isCurrent()) return;
      const frame = readGatewayFrame(event.data);
      if (!frame) {
        scheduleReconnect();
        return;
      }
      if (frame.type === "authenticated") {
        if (!authenticationSent || frame.userId !== deps.userId) {
          finish("error");
          return;
        }
        clearAuthTimer();
        reconnectAttempt = 0;
        publish("authenticated");
        return;
      }
      if (AUTH_FAILURE_TYPES.has(frame.type)) scheduleReconnect();
    };

    current.onerror = () => {
      if (isCurrent()) scheduleReconnect();
    };
    current.onclose = () => {
      if (isCurrent()) scheduleReconnect();
    };
  };

  void connect();
  return () => {
    if (!active) return;
    active = false;
    clearAuthTimer();
    if (reconnectTimer !== null) clearTimeout(reconnectTimer);
    reconnectTimer = null;
    releaseSocket(true);
  };
}
