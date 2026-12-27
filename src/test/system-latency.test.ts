// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { defaultThresholds, latencyInputSchema, latencyStatus, selectedComponents, summarizeLatency } from "@/lib/system/latency";
import { measureHttp, measureSocket, unavailable } from "@/lib/system/latency-probes.server";
import { approvedEndpoint } from "@/lib/system/validation.server";
describe("live latency rules", () => {
  it.each(["rm -rf /", "yaarzo health; curl example.com", "https://example.com", "yaarzo unknown"])("rejects arbitrary commands: %s", (command) => {
    expect(latencyInputSchema.safeParse({ command, thresholds: defaultThresholds }).success).toBe(false);
  });
  it("routes supported commands independently and validates thresholds", () => {
    expect(selectedComponents("yaarzo database")).toEqual(["Supabase"]);
    expect(selectedComponents("yaarzo websocket")).toEqual(["WebSocket handshake", "WebSocket round trip"]);
    expect(latencyInputSchema.safeParse({ command: "yaarzo health", thresholds: { slowMs: 2000, criticalMs: 500, timeoutMs: 8000 } }).success).toBe(false);
    expect(latencyStatus(499, defaultThresholds)).toBe("Healthy");
    expect(latencyStatus(500, defaultThresholds)).toBe("Slow");
    expect(latencyStatus(2000, defaultThresholds)).toBe("Critical");
  });
  it("blocks SSRF hosts, credentials, ports and protocol changes", () => {
    for (const url of ["https://127.0.0.1", "https://evil.test", "https://user:pass@yaarzo.com", "https://yaarzo.com:8080", "http://yaarzo.com"]) expect(() => approvedEndpoint(url, ["yaarzo.com"])).toThrow();
  });
  it("measures actual elapsed headers, does not retain bodies and disables redirects", async () => {
    let tick = 0;
    const cancel = vi.fn();
    const fetcher = vi.fn(async (_url: string | URL | Request, _options?: RequestInit) => ({ ok: true, status: 200, body: { cancel } } as unknown as Response));
    const result = await measureHttp({ component: "Website", endpoint: "https://yaarzo.com" }, defaultThresholds, fetcher, () => (tick += 50));
    expect(result.latencyMs).toBe(50); expect(result.status).toBe("Healthy"); expect(cancel).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ redirect: "error", cache: "no-store" });
  });
  it("reports HTTP failures without pretending failed elapsed time is successful latency", async () => {
    const result = await measureHttp({ component: "API", endpoint: "https://yaarzo.com" }, defaultThresholds, async () => new Response(null, { status: 503 }));
    expect(result.status).toBe("Unavailable"); expect(result.latencyMs).toBeNull(); expect(result.reason).toContain("503");
  });
  it("identifies timeouts and redacts provider error details", async () => {
    const result = await measureHttp({ component: "Supabase", endpoint: "https://yaarzo.com" }, defaultThresholds, async () => { throw new DOMException("private token", "TimeoutError"); });
    expect(result.timedOut).toBe(true); expect(result.reason).not.toContain("private token");
  });
  it("keeps concurrent independent requests and excludes failures from min/average/max", async () => {
    const results = await Promise.all([1,2].map(() => measureHttp({ component: "API", endpoint: "https://yaarzo.com" }, defaultThresholds, async () => new Response("ok"))));
    expect(results).toHaveLength(2);
    const summary = summarizeLatency([{ ...results[0]!, latencyMs: 10 }, { ...results[1]!, latencyMs: 30 }, unavailable("Supabase", "Missing")]);
    expect(summary).toMatchObject({ minMs: 10, avgMs: 20, maxMs: 30, failures: 1, status: "Unavailable" });
  });
  it("separates handshake and matching read-only server pong timings", async () => {
    let clock = 0;
    const socket = { onmessage: null, onerror: null, onclose: null, close: vi.fn(), send: vi.fn((text: string) => {
      const frame = JSON.parse(text);
      queueMicrotask(() => socket.onmessage?.({ data: JSON.stringify(frame.type === "authenticate" ? { type: "diagnostic_authenticated", userId: "admin", protocol: 3 } : { type: "pong", nonce: frame.nonce, serverTime: new Date().toISOString() }) }));
    }) } as { onmessage: ((event: { data: string }) => void) | null; onerror: unknown; onclose: unknown; close: ReturnType<typeof vi.fn>; send: ReturnType<typeof vi.fn> };
    const results = await measureSocket({ endpoint: "wss://ws.yaarzo.com/chat", origin: "https://yaarzo.com", token: "isolated", userId: "admin", thresholds: defaultThresholds }, async () => socket as unknown as WebSocket, () => (clock += 10));
    expect(results.map((r) => r.latencyMs)).toEqual([10, 10]); expect(socket.close).toHaveBeenCalled();
    expect(socket.send.mock.calls.every(([frame]) => !["join", "send_message"].includes(JSON.parse(frame).type))).toBe(true);
  });
  it("times out unmatched diagnostic pongs without inventing round-trip latency", async () => {
    vi.useFakeTimers();
    const socket = { onmessage: null, onerror: null, onclose: null, close: vi.fn(), send: vi.fn() } as unknown as WebSocket;
    try {
      const promise = measureSocket({ endpoint: "wss://ws.yaarzo.com/chat", origin: "https://yaarzo.com", token: "isolated", userId: "admin", thresholds: defaultThresholds }, async () => socket);
      await Promise.resolve();
      socket.onmessage?.({ data: JSON.stringify({ type: "pong", nonce: "wrong", serverTime: new Date().toISOString() }) } as MessageEvent);
      await vi.advanceTimersByTimeAsync(defaultThresholds.timeoutMs);
      const results = await promise;
      expect(results[1]?.latencyMs).toBeNull(); expect(results[1]?.timedOut).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});