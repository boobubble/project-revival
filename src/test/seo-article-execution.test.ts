// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  rpc: vi.fn(),
  direct: vi.fn(),
  validate: vi.fn(),
  gateway: vi.fn(),
  service: {},
}));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: m.admin, seoRpc: m.rpc }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: m.service }));
vi.mock("@/lib/seo-studio/providers.server", () => ({
  validateArticleSelection: m.validate,
  directArticleStream: m.direct,
  ArticleProviderError: class ArticleProviderError extends Error {
    constructor(
      message: string,
      readonly outcome: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("@lovable.dev/ai-gateway", () => ({
  streamResponse: m.gateway,
  GatewayError: class GatewayError extends Error {},
}));
import { executeStudioRun } from "@/lib/seo-studio/studio.server";
import originals from "@/lib/seo-studio/skills/builtin.json";
import { skillOutput } from "./fixtures/seo-skill-output";
import { ARTICLE_OBJECTIVE_PREFIX } from "@/lib/seo-studio/article";
const client = {} as SeoClient;
const input = {
  task_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  run_id: "22222222-2222-4222-8222-222222222222",
};
const selection = { provider: "anthropic" as const, model: "approved-claude" };
function run(
  agent: number,
  chosen = selection as { provider: "openai" | "anthropic"; model: string },
) {
  return {
    id: input.run_id,
    agent,
    inputs: JSON.stringify({
      skills: originals,
      task: { dependencies: [], campaign_id: "33333333-3333-4333-8333-333333333333" },
      campaign: {
        objective: `${ARTICLE_OBJECTIVE_PREFIX}${JSON.stringify({ ...chosen, topic: "Useful communities", contentType: "SEO Blog Article" })}\nInstructions`,
      },
    }),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
  m.validate.mockImplementation(async () => selection);
});
it.each([1, 2, 3, 4, 5, 6, 7])(
  "routes saved article agent %i through its selected provider with exact skill versions",
  async (agent) => {
    m.rpc.mockImplementation(async (_client: unknown, name: string) =>
      name === "seo_studio_begin_skill_run" ? run(agent) : {},
    );
    m.direct.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: JSON.stringify(skillOutput(agent)) };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await executeStudioRun(client, input);
    expect(m.direct).toHaveBeenCalledWith(
      selection,
      expect.stringContaining("Mandatory Yaarzo safeguards"),
      expect.stringContaining("Completed dependency deliverables"),
      expect.anything(),
    );
    expect(m.gateway).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenLastCalledWith(
      m.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _output: expect.objectContaining({
          research: expect.objectContaining({
            provider: "anthropic",
            model: "approved-claude",
            agent,
          }),
          skills: expect.arrayContaining([
            expect.objectContaining({ version: 1, original_sha256: expect.any(String) }),
          ]),
        }),
      }),
      expect.anything(),
    );
  },
);
it("never silently overrides a frozen pipeline provider", async () => {
  m.validate.mockImplementation(async (_client: unknown, data: unknown) => data);
  m.rpc.mockResolvedValue(run(2));
  await expect(
    executeStudioRun(client, { ...input, selection: { provider: "openai", model: "other-model" } }),
  ).rejects.toThrow("cannot be changed");
  expect(m.direct).not.toHaveBeenCalled();
  expect(m.gateway).not.toHaveBeenCalled();
});
it.each([1, 2, 3, 4, 5, 6, 7])(
  "routes OpenAI agent %i with its complete frozen skill manifest and human review requirement",
  async (agent) => {
    const chosen = { provider: "openai" as const, model: "approved-openai" };
    m.validate.mockImplementation(async (_client: unknown, data: unknown) => data);
    m.rpc.mockImplementation(async (_client: unknown, name: string) =>
      name === "seo_studio_begin_skill_run" ? run(agent, chosen) : {},
    );
    m.direct.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: JSON.stringify(skillOutput(agent)) };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await executeStudioRun(client, { ...input, selection: chosen });
    expect(m.direct).toHaveBeenCalledWith(
      expect.objectContaining(chosen),
      expect.stringContaining("Mandatory Yaarzo safeguards"),
      expect.any(String),
      expect.anything(),
    );
    expect(m.gateway).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenLastCalledWith(
      m.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _output: expect.objectContaining({
          research: expect.objectContaining({ ...chosen, agent }),
          skills: originals
            .filter((s) => s.agents.includes(agent))
            .map(({ slug, name, version, original_sha256 }) => ({
              slug,
              name,
              version,
              original_sha256,
            })),
          acceptance: expect.objectContaining({
            independent_review_required: true,
            cms_handoff: "draft-only",
          }),
        }),
      }),
      expect.anything(),
    );
    expect(m.rpc.mock.calls.map((call) => call[1])).toEqual([
      "seo_studio_begin_skill_run",
      "seo_keyword_snapshot",
      "seo_studio_finish_run",
    ]);
  },
);
it.each(["openai", "anthropic"] as const)(
  "rejects changing the frozen %s model without inference or fallback",
  async (provider) => {
    const chosen = { provider, model: `approved-${provider}` };
    m.validate.mockImplementation(async (_client: unknown, data: unknown) => data);
    m.rpc.mockResolvedValue(run(2, chosen));
    await expect(
      executeStudioRun(client, {
        ...input,
        selection: { provider, model: "different-approved-model" },
      }),
    ).rejects.toThrow("cannot be changed");
    expect(m.direct).not.toHaveBeenCalled();
    expect(m.gateway).not.toHaveBeenCalled();
  },
);
