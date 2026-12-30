// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  configAdmin: vi.fn(),
  secret: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: mocks.admin }));
vi.mock("@/lib/system/configuration.server", () => ({
  requireConfigurationAdmin: mocks.configAdmin,
  readApplicationSecret: mocks.secret,
}));
vi.mock("@/lib/system/article-provider.server", () => ({
  readArticleModelSettings: async () => null,
}));
import {
  articleProviderStatus,
  validateArticleSelection,
  directArticleStream,
} from "@/lib/seo-studio/providers.server";
const client = {} as SeoClient;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.admin.mockResolvedValue(undefined);
  mocks.configAdmin.mockResolvedValue(undefined);
  mocks.secret.mockResolvedValue(undefined);
  vi.stubEnv("OPENAI_API_KEY", "isolated-test-key");
  vi.stubEnv("ANTHROPIC_API_KEY", "isolated-test-key");
  vi.stubEnv("YAARZO_OPENAI_MODELS", "approved-openai");
  vi.stubEnv("YAARZO_OPENAI_DEFAULT_MODEL", "approved-openai");
  vi.stubEnv("YAARZO_ANTHROPIC_MODELS", "approved-claude");
  vi.stubEnv("YAARZO_ANTHROPIC_DEFAULT_MODEL", "approved-claude");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("Direct provider boundaries (no real requests)", () => {
  it("denies private settings before reading secrets or contacting providers", async () => {
    mocks.configAdmin.mockRejectedValue(new Error("Configuration administrator required"));
    await expect(articleProviderStatus(client)).rejects.toThrow("administrator");
    expect(mocks.secret).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("reports configuration without pretending a connection was tested", async () => {
    const statuses = await articleProviderStatus(client);
    expect(
      statuses.filter((s) => s.provider !== "scalemax").every((s) => s.status === "Not Tested"),
    ).toBe(true);
    expect(statuses.find((s) => s.provider === "scalemax")?.status).toBe("Not Configured");
    expect(JSON.stringify(statuses)).not.toContain("isolated-test-key");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("blocks missing keys and unsupported models before inference", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(
      validateArticleSelection(client, { provider: "openai", model: "approved-openai" }),
    ).rejects.toThrow("not configured");
    await expect(
      validateArticleSelection(client, { provider: "anthropic", model: "unapproved" }),
    ).rejects.toThrow("administrator-approved");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("uses the existing encrypted secret manager when no hosting key exists", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    mocks.secret.mockResolvedValue("encrypted-test-key");
    await expect(
      validateArticleSelection(client, { provider: "openai", model: "approved-openai" }),
    ).resolves.toMatchObject({ provider: "openai" });
    expect(mocks.secret).toHaveBeenCalledWith("OPENAI_API_KEY");
  });
  it("tests authenticated catalogs and intersects only approved model IDs", async () => {
    mocks.fetch.mockImplementation(
      async (url: string) =>
        new Response(
          JSON.stringify({
            data: [
              { id: url.includes("anthropic") ? "approved-claude" : "approved-openai" },
              { id: "unapproved" },
            ],
          }),
        ),
    );
    const statuses = await articleProviderStatus(client, true);
    expect(statuses.map((s) => s.status)).toEqual(["Connected", "Connected", "Not Configured"]);
    expect(statuses[0]?.models).toEqual(["approved-openai"]);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });
  it("reports invalid-key HTTP category without leaking provider error content", async () => {
    mocks.fetch.mockResolvedValue(new Response("secret and user prompt", { status: 401 }));
    const statuses = await articleProviderStatus(client, true);
    expect(statuses[0]?.detail).toContain("invalid API key (HTTP 401)");
    expect(JSON.stringify(statuses)).not.toContain("secret and user prompt");
  });
  it("sends OpenAI Responses with the exact selected model and schema", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "completed",
          output: [
            {
              type: "message",
              content: [
                { type: "output_text", text: '{"deliverable":"Complete"}', annotations: [] },
              ],
            },
          ],
        }),
      ),
    );
    const stream = await directArticleStream(
      { provider: "openai", model: "approved-openai" },
      "instructions",
      "saved brief",
      { type: "object" },
    );
    const events = [];
    for await (const event of stream) events.push(event);
    expect(events.at(-1)?.type).toBe("response.completed");
    expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.openai.com/v1/responses");
    expect(JSON.parse(mocks.fetch.mock.calls[0]?.[1].body)).toMatchObject({
      model: "approved-openai",
      store: false,
      text: { format: { type: "json_schema" } },
    });
  });
  it("sends Anthropic Messages, never OpenAI fields or fallback", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [{ type: "text", text: '{"deliverable":"Complete"}' }],
        }),
      ),
    );
    await directArticleStream(
      { provider: "anthropic", model: "approved-claude" },
      "instructions",
      "saved brief",
      { type: "object" },
    );
    expect(mocks.fetch.mock.calls[0]?.[0]).toBe("https://api.anthropic.com/v1/messages");
    const body = JSON.parse(mocks.fetch.mock.calls[0]?.[1].body);
    expect(body).toMatchObject({
      model: "approved-claude",
      system: "instructions",
      output_config: { format: { type: "json_schema" } },
    });
    expect(body.text).toBeUndefined();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it("retains actual Anthropic search sources and search count", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [
            {
              type: "web_search_tool_result",
              content: [{ url: "https://example.org/research", title: "Actual source" }],
            },
            {
              type: "text",
              text: '{"deliverable":"Complete"}',
              citations: [{ url: "https://example.org/research", title: "Actual source" }],
            },
          ],
        }),
      ),
    );
    const stream = await directArticleStream(
      { provider: "anthropic", model: "approved-claude" },
      "",
      "",
      {},
    );
    const events = [];
    for await (const event of stream) events.push(event);
    expect(events.filter((e) => e.type === "response.output_item.done")).toHaveLength(1);
    expect(events).toContainEqual(
      expect.objectContaining({
        annotation: expect.objectContaining({ url: "https://example.org/research" }),
      }),
    );
    expect(JSON.parse(mocks.fetch.mock.calls[0]?.[1].body).tools).toEqual([
      { type: "web_search_20250305", name: "web_search", max_uses: 3 },
    ]);
  });
  it("rejects native search failure instead of fabricating evidence", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [
            { type: "web_search_tool_result", content: { type: "web_search_tool_result_error" } },
            { type: "text", text: "partial" },
          ],
        }),
      ),
    );
    await expect(
      directArticleStream({ provider: "anthropic", model: "approved-claude" }, "", "", {}),
    ).rejects.toThrow("web research returned an error");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
  it.each(["max_tokens", "refusal", "tool_use"])(
    "rejects Anthropic %s without saving partial output",
    async (stop_reason) => {
      mocks.fetch.mockResolvedValue(
        new Response(JSON.stringify({ stop_reason, content: [{ type: "text", text: "partial" }] })),
      );
      await expect(
        directArticleStream({ provider: "anthropic", model: "approved-claude" }, "", "", {}),
      ).rejects.toThrow("no partial");
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
    },
  );
  it("never automatically replays an unknown inference outcome", async () => {
    mocks.fetch.mockRejectedValue(new Error("network failed"));
    await expect(
      directArticleStream({ provider: "openai", model: "approved-openai" }, "", "", {}),
    ).rejects.toMatchObject({ outcome: "unknown" });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
});
