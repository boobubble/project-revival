import { describe, expect, it, vi } from "vitest";
import { gatewayEnvironment, probeGateway, suggestGateway } from "@/lib/system/websocket-setup";

describe("portable gateway setup", () => {
  it.each(["yaarzo.com", "example.com", "community.example.net"])(
    "suggests separate domain without binding to the production project: %s",
    (host) => {
      const value = suggestGateway(`https://${host}`);
      expect(value.url).toBe(`wss://ws.${host}/chat`);
      expect(gatewayEnvironment(value)).toContain(`CHAT_ALLOWED_ORIGINS=https://${host}`);
      expect(gatewayEnvironment(value)).toContain("SUPABASE_SERVICE_ROLE_KEY=\n");
    },
  );
  it("supports explicitly configured subdomains and rejects injection or credentials", () => {
    expect(
      gatewayEnvironment({
        url: "wss://realtime.example.net/socket/chat",
        allowedOrigins: ["https://example.com"],
      }),
    ).toContain("CHAT_PATH=/socket/chat");
    expect(() =>
      gatewayEnvironment({ url: "wss://user:secret@example.com/chat", allowedOrigins: [] }),
    ).toThrow();
    expect(() =>
      gatewayEnvironment({
        url: "wss://example.com/chat",
        allowedOrigins: ["https://example.com/\nPORT=4"],
      }),
    ).toThrow();
  });
  it("accepts only a matching read-only diagnostic acknowledgment and closes its socket", async () => {
    const socket = {
      readyState: 1,
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
      send: vi.fn(),
      close: vi.fn(),
    } as unknown as WebSocket;
    const result = probeGateway({
      endpoint: "wss://ws.example.com/chat",
      userId: "buyer",
      accessToken: "fixture-only",
      timeoutMs: 1000,
      signal: new AbortController().signal,
      createSocket: () => socket,
    });
    socket.onopen?.(new Event("open"));
    expect(socket.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "authenticate", token: "fixture-only", diagnostic: true }),
    );
    socket.onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({ type: "diagnostic_authenticated", userId: "buyer", protocol: 3 }),
      }),
    );
    expect(await result).toMatch(/^\d{4}-/);
    expect(socket.close).toHaveBeenCalled();
  });
  it("rejects old protocol success and aborted probes rather than claiming authentication", async () => {
    const socket = { readyState: 1, close: vi.fn() } as unknown as WebSocket;
    const result = probeGateway({
      endpoint: "wss://example.com/chat",
      userId: "buyer",
      accessToken: "fixture",
      timeoutMs: 1000,
      signal: new AbortController().signal,
      createSocket: () => socket,
    });
    socket.onmessage?.(
      new MessageEvent("message", {
        data: JSON.stringify({ type: "authenticated", userId: "buyer" }),
      }),
    );
    await expect(result).rejects.toThrow("does not support read-only");
    const controller = new AbortController();
    controller.abort();
    const createSocket = vi.fn();
    await expect(
      probeGateway({
        endpoint: "wss://example.com/chat",
        userId: "buyer",
        accessToken: "fixture",
        timeoutMs: 1000,
        signal: controller.signal,
        createSocket,
      }),
    ).rejects.toThrow("cancelled");
    expect(createSocket).not.toHaveBeenCalled();
  });
});
