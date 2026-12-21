export function suggestGateway(origin: string) {
  const app = new URL(origin);
  if (app.protocol !== "https:" || app.username || app.password)
    throw new Error("Use your published HTTPS application domain.");
  const host = app.hostname.startsWith("www.") ? app.hostname.slice(4) : app.hostname;
  return {
    url: `wss://ws.${host}/chat`,
    healthUrl: `https://ws.${host}/health`,
    allowedOrigins: [app.origin],
  };
}
export function gatewayEnvironment(input: { url: string; allowedOrigins: string[] }) {
  const endpoint = new URL(input.url);
  if (
    endpoint.protocol !== "wss:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  )
    throw new Error("Use a WSS endpoint without credentials or query parameters.");
  const path = endpoint.pathname;
  if (!/^\/[a-zA-Z0-9/_-]{1,80}$/.test(path) || path.endsWith("/"))
    throw new Error("Use a valid gateway path.");
  const origins = input.allowedOrigins.map((origin) => {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || parsed.protocol !== "https:")
      throw new Error("Use exact HTTPS origins.");
    return parsed.origin;
  });
  if (!origins.length || origins.length > 20)
    throw new Error("Configure at least one allowed application origin.");
  return `# No credentials included. Fill private values on the gateway host only.\nHOST=127.0.0.1\nPORT=3002\nCHAT_PATH=${path}\nCHAT_ALLOWED_ORIGINS=${origins.join(",")}\nCHAT_AUTH_MODE=jwks\nSUPABASE_URL=\nSUPABASE_PUBLISHABLE_KEY=\nSUPABASE_SERVICE_ROLE_KEY=\n# Public WSS endpoint: ${endpoint.href}\n`;
}
export function probeGateway(input: {
  endpoint: string;
  userId: string;
  accessToken: string;
  timeoutMs: number;
  signal: AbortSignal;
  createSocket: (endpoint: string) => WebSocket;
}): Promise<string> {
  return new Promise((resolve, reject) => {
    let socket: WebSocket | null = null;
    let finished = false;
    const finish = (error?: string) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      input.signal.removeEventListener("abort", abort);
      if (socket) {
        socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
        if (socket.readyState < 2) socket.close(1000);
      }
      if (error) reject(new Error(error));
      else resolve(new Date().toISOString());
    };
    const abort = () => finish("Connection check cancelled.");
    const timer = setTimeout(
      () => finish("Gateway authentication timed out. Check origin, TLS and protocol version."),
      input.timeoutMs,
    );
    if (input.signal.aborted) {
      abort();
      return;
    }
    input.signal.addEventListener("abort", abort, { once: true });
    try {
      socket = input.createSocket(input.endpoint);
      socket.onopen = () => {
        try {
          socket?.send(
            JSON.stringify({ type: "authenticate", token: input.accessToken, diagnostic: true }),
          );
        } catch {
          finish("Could not send authentication check.");
        }
      };
      socket.onmessage = (event) => {
        try {
          if (typeof event.data !== "string" || event.data.length > 4096) return;
          const frame: unknown = JSON.parse(event.data);
          if (!frame || typeof frame !== "object") return;
          const value = frame as Record<string, unknown>;
          if (
            value["type"] === "diagnostic_authenticated" &&
            value["userId"] === input.userId &&
            value["protocol"] === 3
          )
            finish();
          else if (value["type"] === "auth_error") finish("Gateway rejected this account session.");
          else
            finish(
              "Gateway does not support read-only setup diagnostics. Upgrade before connecting.",
            );
        } catch {
          finish("Gateway returned an invalid diagnostic response.");
        }
      };
      socket.onerror = () =>
        finish("Socket connection failed. Check TLS, allowed origin and reverse proxy.");
      socket.onclose = () => finish("Gateway closed before authentication was verified.");
    } catch {
      finish("Could not open this WebSocket endpoint.");
    }
  });
}
