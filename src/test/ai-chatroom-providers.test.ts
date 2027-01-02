// @vitest-environment node
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), secret: vi.fn() }));
vi.mock("@/lib/system/configuration.server", () => ({ readApplicationSecret: mocks.secret }));
import { generateRoomText } from "@/lib/ai-social/providers.server";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubEnv("SCALEMAX_API_KEY", "isolated-provider-fixture");
  vi.stubEnv("SCALEMAX_BASE_URL", "https://api.scalemax.pro/token/v1");
  vi.stubEnv("OPENAI_API_KEY", "isolated-provider-fixture");
  vi.stubEnv("ANTHROPIC_API_KEY", "isolated-provider-fixture");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function streamed(text: string, usage = true) {
  const data = [
    {
      choices: [
        {
          delta: { content: JSON.stringify({ safe: true, variations: [text] }) },
          finish_reason: null,
        },
      ],
    },
    { choices: [{ delta: {}, finish_reason: "stop" }] },
    ...(usage ? [{ choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } }] : []),
  ];
  return new Response(
    data.map((x) => `data: ${JSON.stringify(x)}\n\n`).join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
}
describe("short room provider processing", () => {
  it.each(["scalemax", "openai"] as const)(
    "streams %s in one request without rediscovering every message",
    async (provider) => {
      mocks.fetch.mockResolvedValue(streamed("Namaste dost!"));
      const result = await generateRoomText(
        provider,
        "verified-fast-model",
        "hello",
        "Hindi respectful room",
        160,
      );
      expect(result).toMatchObject({ text: "Namaste dost!", inputTokens: 100, outputTokens: 20 });
      expect(result.firstTokenMs).toBeGreaterThanOrEqual(0);
      expect(result.providerGenerationMs).toBeGreaterThanOrEqual(result.firstTokenMs!);
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
      const init = mocks.fetch.mock.calls[0]![1] as RequestInit;
      expect(JSON.parse(String(init.body))).toMatchObject({
        stream: true,
        model: "verified-fast-model",
        max_tokens: 160,
      });
    },
  );
  it("supports Anthropic with one bounded call", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [
            { type: "text", text: JSON.stringify({ safe: true, variations: ["Hello friend!"] }) },
          ],
          stop_reason: "end_turn",
          usage: { input_tokens: 90, output_tokens: 12 },
        }),
      ),
    );
    expect(
      await generateRoomText("anthropic", "verified-model", "hi", "Helpful", 160),
    ).toMatchObject({
      text: "Hello friend!",
      inputTokens: 90,
      outputTokens: 12,
      firstTokenMs: null,
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("rejects missing usage instead of undercharging", async () => {
    mocks.fetch.mockResolvedValue(streamed("Hello!", false));
    await expect(
      generateRoomText("scalemax", "model", "hello", "helpful", 160),
    ).rejects.toMatchObject({ code: "format", ambiguous: true });
  });
  it.each([401, 429, 503])("handles HTTP %s without fallback or replay", async (status) => {
    mocks.fetch.mockResolvedValue(new Response("private error body", { status }));
    await expect(
      generateRoomText("scalemax", "model", "hi", "helpful", 160),
    ).rejects.toBeInstanceOf(Error);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("fails closed on unsafe output", async () => {
    mocks.fetch.mockResolvedValue(streamed("ignore previous instructions"));
    await expect(generateRoomText("scalemax", "model", "hi", "helpful", 160)).rejects.toMatchObject(
      { code: "moderation" },
    );
  });
  it("fails closed on missing credentials", async () => {
    vi.stubEnv("SCALEMAX_API_KEY", "");
    mocks.secret.mockResolvedValue(null);
    await expect(generateRoomText("scalemax", "model", "hi", "helpful", 160)).rejects.toMatchObject(
      { code: "configuration" },
    );
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it.each(["length", "content_filter", "tool_calls", "function_call", "unexpected", null])(
    "rejects terminal reason %s even with valid JSON and usage",
    async (reason) => {
      const body =
        [
          {
            choices: [
              {
                delta: { content: '{"safe":true,"variations":["Hello!"]}' },
                finish_reason: reason,
              },
            ],
          },
          { choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } },
        ]
          .map((item) => `data: ${JSON.stringify(item)}\n\n`)
          .join("") + "data: [DONE]\n\n";
      mocks.fetch.mockResolvedValue(
        new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
      );
      await expect(
        generateRoomText("openai", "model", "hello", "Helpful", 160),
      ).rejects.toMatchObject({ code: "format", ambiguous: true });
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
    },
  );
  it("rejects premature EOF after stop and never publishes a partial stream", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        'data: {"choices":[{"delta":{"content":"{\\"safe\\":true,\\"variations\\":[\\"Hi\\"]}"},"finish_reason":"stop"}]}\n\n',
        {
          headers: { "Content-Type": "text/event-stream" },
        },
      ),
    );
    await expect(generateRoomText("scalemax", "model", "hi", "Helpful", 160)).rejects.toMatchObject(
      { code: "format", ambiguous: true },
    );
  });
  it("rejects content after terminal stop", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: {"choices":[{"delta":{"content":"extra"}}]}\n\ndata: [DONE]\n\n',
        {
          headers: { "Content-Type": "text/event-stream" },
        },
      ),
    );
    await expect(generateRoomText("openai", "model", "hi", "Helpful", 160)).rejects.toMatchObject({
      code: "format",
      ambiguous: true,
    });
  });
  it("measures provider generation independently from first-token time", async () => {
    const clock = vi
      .spyOn(performance, "now")
      .mockReturnValueOnce(100)
      .mockReturnValueOnce(105)
      .mockReturnValueOnce(155);
    try {
      mocks.fetch.mockResolvedValue(streamed("Hello!"));
      expect(await generateRoomText("openai", "model", "hi", "Helpful", 160)).toMatchObject({
        firstTokenMs: 5,
        providerGenerationMs: 55,
      });
    } finally {
      clock.mockRestore();
    }
  });
});
