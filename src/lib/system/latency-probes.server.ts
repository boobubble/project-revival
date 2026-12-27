import { latencyStatus, type LatencyInput, type LatencyResult } from "./latency";

export type HttpProbe = { component: string; endpoint: string; headers?: Record<string, string> };
export async function measureHttp(probe: HttpProbe, thresholds: LatencyInput["thresholds"], fetcher: typeof fetch = fetch, now = () => performance.now()): Promise<LatencyResult> {
  const start = now();
  const signal = AbortSignal.timeout(thresholds.timeoutMs);
  try {
    const response = await fetcher(probe.endpoint, { ...(probe.headers ? { headers: probe.headers } : {}), signal, redirect: "error", cache: "no-store" });
    const elapsedMs = Math.max(0, now() - start);
    await response.body?.cancel();
    return { component: probe.component, endpoint: probe.endpoint, kind: "HTTP headers", latencyMs: response.ok ? elapsedMs : null, elapsedMs, status: response.ok ? latencyStatus(elapsedMs, thresholds) : "Unavailable", reason: response.ok ? "HTTP response headers received; body not retained." : `HTTP ${response.status}; endpoint did not pass availability check.`, timedOut: false, httpStatus: response.status };
  } catch (error) {
    const timedOut = signal.aborted || (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name));
    return { component: probe.component, endpoint: probe.endpoint, kind: "HTTP headers", latencyMs: null, elapsedMs: Math.max(0, now() - start), status: "Unavailable", reason: timedOut ? "Request exceeded the configured timeout." : "Network/TLS/DNS request failed, or a redirect was blocked. Response details are not exposed.", timedOut };
  }
}
export function unavailable(component: string, reason: string, endpoint = "Not configured"): LatencyResult {
  return { component, endpoint, kind: component === "WebSocket round trip" ? "WebSocket round trip" : component === "WebSocket handshake" ? "WebSocket handshake" : "HTTP headers", latencyMs: null, elapsedMs: null, status: "Unavailable", reason, timedOut: false };
}
export async function measureSocket(input: { endpoint: string; origin: string; token: string; userId: string; thresholds: LatencyInput["thresholds"] }, createSocket?: () => Promise<WebSocket>, now = () => performance.now()): Promise<LatencyResult[]> {
  const start = now();
  let socket: WebSocket | undefined;
  let handshake: LatencyResult = unavailable("WebSocket handshake", "Connection did not complete.", input.endpoint);
  return new Promise((resolve) => {
    let done = false;
    let pingAt: number | null = null;
    const nonce = crypto.randomUUID();
    const finish = (rtt: LatencyResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (socket) { socket.onmessage = socket.onerror = socket.onclose = null; try { socket.close(1000); } catch { /* transport already closed */ } }
      resolve([handshake, rtt]);
    };
    const timer = setTimeout(() => {
      if (handshake.latencyMs === null) handshake = { ...handshake, timedOut: true, reason: "WebSocket handshake exceeded the configured timeout." };
      finish({ ...unavailable("WebSocket round trip", "Diagnostic ping/pong exceeded the configured timeout.", input.endpoint), timedOut: true });
    }, input.thresholds.timeoutMs);
    void (async () => {
      try {
        if (createSocket) socket = await createSocket();
        else {
          // Cloudflare Workers support outbound upgrade sockets, with an explicit trusted origin.
          const response = await fetch(input.endpoint.replace(/^wss:/, "https:"), { headers: { Upgrade: "websocket", Origin: input.origin }, redirect: "error", signal: AbortSignal.timeout(input.thresholds.timeoutMs) });
          socket = (response as Response & { webSocket?: WebSocket }).webSocket;
          if (!socket) throw new Error("upgrade_unavailable");
          (socket as WebSocket & { accept(): void }).accept();
        }
        if (done) { socket.close(); return; }
        const ms = Math.max(0, now() - start);
        handshake = { component: "WebSocket handshake", endpoint: input.endpoint, kind: "WebSocket handshake", latencyMs: ms, elapsedMs: ms, status: latencyStatus(ms, input.thresholds), reason: "Transport upgrade completed; separate authenticated ping/pong follows.", timedOut: false };
        socket.onmessage = (event) => {
          if (typeof event.data !== "string" || event.data.length > 4096) return;
          try {
            const frame = JSON.parse(event.data) as Record<string, unknown>;
            if (frame["type"] === "diagnostic_authenticated" && frame["userId"] === input.userId && frame["protocol"] === 3) {
              pingAt = now();
              socket?.send(JSON.stringify({ type: "ping", nonce }));
            } else if (frame["type"] === "pong" && frame["nonce"] === nonce && typeof frame["serverTime"] === "string" && pingAt !== null) {
              const ms = Math.max(0, now() - pingAt);
              finish({ component: "WebSocket round trip", endpoint: input.endpoint, kind: "WebSocket round trip", latencyMs: ms, elapsedMs: ms, status: latencyStatus(ms, input.thresholds), reason: "Matching nonce returned by server-generated diagnostic pong; no device lease or room join.", timedOut: false });
            } else if (frame["type"] === "auth_error") finish(unavailable("WebSocket round trip", "Gateway rejected the administrator session.", input.endpoint));
          } catch { finish(unavailable("WebSocket round trip", "Invalid diagnostic response.", input.endpoint)); }
        };
        socket.onerror = () => finish(unavailable("WebSocket round trip", "Socket transport failed.", input.endpoint));
        socket.onclose = () => finish(unavailable("WebSocket round trip", "Gateway closed the read-only diagnostic before ping/pong; installed version may not support diagnosticPing. No leased chat session was attempted.", input.endpoint));
        socket.send(JSON.stringify({ type: "authenticate", token: input.token, diagnostic: true, diagnosticPing: true }));
      } catch {
        finish(unavailable("WebSocket round trip", "Trusted WebSocket upgrade failed or this server environment does not support outbound upgrades. Check TLS, allowed origin and gateway version.", input.endpoint));
      }
    })();
  });
}