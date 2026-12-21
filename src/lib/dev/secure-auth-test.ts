/** Isolated one-shot diagnostic; never imported by production chat. */
import { CHAT_GATEWAY_ENDPOINT } from "@/lib/chat/gateway";
export const SECURE_AUTH_TEST_ENDPOINT = CHAT_GATEWAY_ENDPOINT;
export type AuthTestState = {
  connection: "idle" | "connecting" | "connected" | "closed";
  authentication: "not tested" | "pending" | "success" | "failure";
  message: string;
  responseType: string | null;
  userId: string | null;
};
export const initialAuthTestState: AuthTestState = {
  connection: "idle",
  authentication: "not tested",
  message: "Sign in before starting the test.",
  responseType: null,
  userId: null,
};
type Session = { userId: string; accessToken: string };
type Dependencies = {
  endpoint?: string;
  readSession: () => Promise<Session | null>;
  createSocket: (endpoint: string) => WebSocket;
  onState: (state: AuthTestState) => void;
};

/** Only allow non-secret fields; never render raw frames, errors or close reasons. */
export function readAuthTestResponse(raw: unknown): { type: string; userId: string | null } | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const type = record["type"];
    if (typeof type !== "string" || !/^[a-zA-Z_]{1,48}$/.test(type)) return null;
    const id = record["userId"];
    return {
      type,
      userId:
        typeof id === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
          ? id
          : null,
    };
  } catch {
    return null;
  }
}

export function startSecureAuthTest(deps: Dependencies): () => void {
  let stopped = false;
  let sent = false;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let state = { ...initialAuthTestState };
  const publish = (patch: Partial<AuthTestState>) => {
    if (stopped) return;
    state = { ...state, ...patch };
    deps.onState(state);
  };
  const dispose = () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close();
      socket = null;
    }
  };
  const fail = (message: string) => {
    publish({ connection: "closed", authentication: "failure", message, userId: null });
    dispose();
  };
  publish({
    connection: "connecting",
    authentication: "pending",
    message: "Checking the current session.",
  });
  timer = setTimeout(() => fail("Authentication timed out."), 15000);
  void (async () => {
    try {
      // Retain identity only. Read a fresh token on open, not into React state or a socket closure.
      const userId = (await deps.readSession())?.userId;
      if (stopped) return;
      if (!userId) {
        fail("An already signed-in account is required.");
        return;
      }
      const endpoint = deps.endpoint ?? SECURE_AUTH_TEST_ENDPOINT;
      if (!endpoint) {
        fail("Configure this installation’s gateway endpoint first.");
        return;
      }
      const ws = deps.createSocket(endpoint);
      socket = ws;
      ws.onopen = () => {
        if (stopped || sent) return;
        void (async () => {
          try {
            const current = await deps.readSession();
            if (stopped || sent) return;
            if (!current?.accessToken || current.userId !== userId) {
              fail("The signed-in account changed or the session ended.");
              return;
            }
            if (ws.readyState !== 1) {
              fail("Connection closed before authentication.");
              return;
            }
            publish({ connection: "connected", message: "Authenticating." });
            ws.send(JSON.stringify({ type: "authenticate", token: current.accessToken }));
            sent = true;
          } catch {
            if (!stopped) fail("Authentication could not be sent.");
          }
        })();
      };
      ws.onmessage = (event: MessageEvent<unknown>) => {
        if (stopped) return;
        const response = readAuthTestResponse(event.data);
        if (!response) {
          fail("Unsupported server response.");
          return;
        }
        publish({ responseType: response.type });
        if (sent && response.type === "authenticated" && response.userId === userId) {
          if (timer !== null) clearTimeout(timer);
          publish({
            authentication: "success",
            userId: response.userId,
            message: "Authentication succeeded.",
          });
        } else if (
          ["error", "auth_error", "unauthorized", "authentication_failed"].includes(
            response.type,
          ) ||
          response.type === "authenticated"
        ) {
          fail("Authentication was rejected or the returned identity did not match.");
        } else {
          publish({ message: "Response received; authentication is not confirmed." });
        }
      };
      ws.onerror = () => fail("The secure connection failed.");
      ws.onclose = (event) => {
        publish({
          connection: "closed",
          authentication:
            event.code !== 1008 && state.authentication === "success" ? "success" : "failure",
          userId: event.code === 1008 ? null : state.userId,
          message: event.code === 1008 ? "Authentication rejected (1008)." : "Connection closed.",
        });
        dispose();
      };
    } catch {
      if (!stopped) fail("The session or secure connection is unavailable.");
    }
  })();
  return dispose;
}
