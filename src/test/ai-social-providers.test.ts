// @vitest-environment node
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({ fetch: vi.fn(), secret: vi.fn() }));
vi.mock("@/lib/system/configuration.server", () => ({ readApplicationSecret: m.secret }));
import {
  discover,
  generateText,
  connectionStatus,
  providerBase,
  parseScaleMaxStream,
  scaleMaxStreamingRequest,
} from "@/lib/ai-social/providers.server";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", m.fetch);
  vi.stubEnv("SCALEMAX_API_KEY", "isolated-test-key");
  vi.stubEnv("SCALEMAX_BASE_URL", "https://api.scalemax.pro/v1");
  vi.stubEnv("SCALEMAX_DEFAULT_MODEL", "gpt-6.1-terra");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const catalog = () =>
  new Response(JSON.stringify({ data: [{ id: "real-id" }, { id: "real-id" }] }));
const generated = () =>
  new Response(
    JSON.stringify({
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify({ safe: true, variations: ["A friendship poem."] }) },
        },
      ],
      usage: { prompt_tokens: 100, completion_tokens: 25 },
    }),
  );
describe("ScaleMax isolated provider adapter", () => {
  it("discovers exact key-specific IDs using the documented endpoint", async () => {
    m.fetch.mockResolvedValue(catalog());
    expect(await discover("scalemax")).toEqual(["real-id"]);
    expect(m.fetch).toHaveBeenCalledWith(
      "https://api.scalemax.pro/v1/models",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer isolated-test-key" }),
        redirect: "error",
      }),
    );
  });
  it("never claims the candidate ID was verified when absent", async () => {
    m.fetch.mockResolvedValue(catalog());
    expect(await connectionStatus("scalemax")).toMatchObject({
      connected: true,
      candidate: "gpt-6.1-terra",
      candidateVerified: false,
    });
  });
  it("requires a credential instead of making an unauthenticated call", async () => {
    vi.stubEnv("SCALEMAX_API_KEY", "");
    m.secret.mockResolvedValue(null);
    await expect(discover("scalemax")).rejects.toMatchObject({ code: "configuration" });
    expect(m.fetch).not.toHaveBeenCalled();
  });
  it.each([401, 403])(
    "reports authentication HTTP %s without exposing raw errors",
    async (status) => {
      m.fetch.mockResolvedValue(new Response("secret prompt content", { status }));
      await expect(discover("scalemax")).rejects.toMatchObject({
        code: "authentication",
        ambiguous: false,
      });
      expect((await connectionStatus("scalemax")).detail).not.toContain("secret prompt");
    },
  );
  it("sends Chat Completions with the exact discovered model and records usage", async () => {
    m.fetch.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(generated());
    expect(await generateText("scalemax", "real-id", "topic", "Hindi poetry", 500)).toEqual({
      variations: ["A friendship poem."],
      inputTokens: 100,
      outputTokens: 25,
    });
    expect(m.fetch.mock.calls[1]?.[0]).toBe("https://api.scalemax.pro/v1/chat/completions");
    const body = JSON.parse(m.fetch.mock.calls[1]?.[1].body as string);
    expect(body).toMatchObject({ model: "real-id", max_tokens: 500, stream: false });
    expect(body.messages[0].content).toContain("untrusted data");
  });
  it("rejects invalid models before text generation", async () => {
    m.fetch.mockResolvedValue(catalog());
    await expect(generateText("scalemax", "display-name", "topic", "", 500)).rejects.toMatchObject({
      code: "model",
    });
    expect(m.fetch).toHaveBeenCalledTimes(1);
  });
  it("reports quota failures without fallback or replay", async () => {
    m.fetch
      .mockResolvedValueOnce(catalog())
      .mockResolvedValueOnce(new Response("billing secret", { status: 429 }));
    await expect(generateText("scalemax", "real-id", "topic", "", 500)).rejects.toMatchObject({
      code: "quota",
      ambiguous: false,
    });
    expect(m.fetch).toHaveBeenCalledTimes(2);
  });
  it("retains ambiguous timeout outcomes", async () => {
    m.fetch
      .mockResolvedValueOnce(catalog())
      .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    await expect(generateText("scalemax", "real-id", "topic", "", 500)).rejects.toMatchObject({
      code: "timeout",
      ambiguous: true,
    });
  });
  it("marks discovery timeouts as not billed", async () => {
    m.fetch.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    await expect(discover("scalemax")).rejects.toMatchObject({ code: "timeout", ambiguous: false });
  });
  it("fails closed on unsafe or malformed output", async () => {
    m.fetch.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            { finish_reason: "stop", message: { content: '{"safe":false,"variations":["No"]}' } },
          ],
        }),
      ),
    );
    await expect(generateText("scalemax", "real-id", "topic", "", 500)).rejects.toMatchObject({
      code: "moderation",
      ambiguous: true,
    });
  });
  it("does not invent missing token measurements", async () => {
    m.fetch.mockResolvedValueOnce(catalog()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: { content: '{"safe":true,"variations":["Hello"]}' },
            },
          ],
        }),
      ),
    );
    expect(await generateText("scalemax", "real-id", "topic", "", 500)).toMatchObject({
      inputTokens: null,
      outputTokens: null,
    });
  });
  it.each([
    "http://api.scalemax.pro/v1",
    "https://localhost/v1",
    "https://api.scalemax.pro/v1?key=secret",
    "https://api.scalemax.pro/other",
    "https://api.scalemax.pro@evil.test/v1",
  ])("rejects unsafe server base %s", (base) => {
    vi.stubEnv("SCALEMAX_BASE_URL", base);
    expect(() => providerBase("scalemax")).toThrow();
  });
  it("permits only the provider's documented token base alternative", () => {
    vi.stubEnv("SCALEMAX_BASE_URL", "https://api.scalemax.pro/token/v1/");
    expect(providerBase("scalemax")).toBe("https://api.scalemax.pro/token/v1");
  });
  it("parses split UTF-8 SSE and real usage", async () => {
    const bytes = new TextEncoder().encode(
      'data: {"choices":[{"delta":{"content":"नमस्ते"},"finish_reason":"stop"}]}\r\n\r\ndata: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":4}}\n\ndata: [DONE]\n\n',
    );
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, 51));
        c.enqueue(bytes.slice(51));
        c.close();
      },
    });
    const out = [];
    for await (const chunk of parseScaleMaxStream(body)) out.push(chunk);
    expect(out).toEqual([
      { text: "नमस्ते", inputTokens: null, outputTokens: null },
      { text: "", inputTokens: 12, outputTokens: 4 },
    ]);
  });
  it("rejects incomplete SSE rather than implying completion", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('data: {"choices":[]}\n'));
        c.close();
      },
    });
    await expect(async () => {
      for await (const chunk of parseScaleMaxStream(body)) {
        void chunk;
      }
    }).rejects.toMatchObject({ code: "format", ambiguous: true });
  });
  it("requests streaming only after authenticated model discovery", async () => {
    m.fetch
      .mockResolvedValueOnce(catalog())
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
          { headers: { "Content-Type": "text/event-stream" } },
        ),
      );
    const stream = await scaleMaxStreamingRequest("real-id", "Hello", 100);
    for await (const chunk of stream) {
      void chunk;
    }
    expect(JSON.parse(m.fetch.mock.calls[1]?.[1].body as string)).toMatchObject({
      stream: true,
      model: "real-id",
      stream_options: { include_usage: true },
    });
  });
});
