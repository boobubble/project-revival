// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  rpc: vi.fn(),
  stream: vi.fn(),
  service: { rpc: vi.fn() },
}));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: mocks.admin, seoRpc: mocks.rpc }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mocks.service }));
vi.mock("@lovable.dev/ai-gateway", () => ({
  streamResponse: mocks.stream,
  GatewayError: class GatewayError extends Error {
    outcome = "unknown";
  },
}));
import originals from "@/lib/seo-studio/skills/builtin.json";
import { assignedSkills, skillSchema } from "@/lib/seo-studio/skills";
import { skillOutput } from "./fixtures/seo-skill-output";
import { executeStudioRun, studioCommand, studioSnapshot } from "@/lib/seo-studio/studio.server";
import { SKILL_SAFEGUARDS, SKILL_SAFEGUARDS_VERSION } from "@/lib/seo-studio/skills";
const client = {} as SeoClient;
const input = {
  task_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  run_id: "22222222-2222-4222-8222-222222222222",
};
const run = {
  id: input.run_id,
  agent: 2,
  inputs: JSON.stringify({
    objective: "Department test",
    skills: originals,
    task: { dependencies: [], campaign_id: "33333333-3333-4333-8333-333333333333" },
  }),
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue(undefined);
  mocks.rpc.mockResolvedValue(run);
});
describe("SEO Studio server boundaries", () => {
  it("denies all work when role checks fail", async () => {
    mocks.admin.mockRejectedValue(new Error("Administrator access is required."));
    await expect(studioCommand(client, "campaign", {})).rejects.toThrow("Administrator");
    await expect(studioSnapshot(client, null, 0)).rejects.toThrow("Administrator");
    await expect(executeStudioRun(client, input)).rejects.toThrow("Administrator");
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.stream).not.toHaveBeenCalled();
  });
  it("does not call AI when the saved execution gate refuses", async () => {
    mocks.rpc.mockRejectedValue(new Error("Execution disabled"));
    await expect(executeStudioRun(client, input)).rejects.toThrow("Execution disabled");
    expect(mocks.stream).not.toHaveBeenCalled();
  });
  it("consumes the complete stream and demotes generated facts for review", async () => {
    const output = {
      ...skillOutput(2),
      deliverable: "Complete notes",
      evidence: [
        {
          classification: "Verified fact",
          claim: "Claim",
          source: "No external research",
          collectedAt: "unavailable",
        },
      ],
      recommendations: [],
      blockers: [],
    };
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: JSON.stringify(output) };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await executeStudioRun(client, input);
    expect(mocks.stream).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-6.1-sol",
        reasoning: { effort: "low" },
        text: expect.objectContaining({
          format: expect.objectContaining({ type: "json_schema", strict: true }),
        }),
      }),
    );
    expect(mocks.rpc).toHaveBeenLastCalledWith(
      mocks.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _status: "succeeded",
        _output: expect.objectContaining({
          evidence: [expect.objectContaining({ classification: "Unverified assumption" })],
        }),
      }),
      expect.anything(),
    );
  });
  it("records invalid output as failure without replay", async () => {
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: '{"deliverable":""}' };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await expect(executeStudioRun(client, input)).rejects.toThrow("Inputs are saved");
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenLastCalledWith(
      mocks.service,
      "seo_studio_finish_run",
      expect.objectContaining({ _status: "failed" }),
      expect.anything(),
    );
  });
  it("never treats a partial stream as completed", async () => {
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: "partial" };
      })(),
    );
    await expect(executeStudioRun(client, input)).rejects.toThrow();
    expect(mocks.stream).toHaveBeenCalledTimes(1);
  });
});

describe("Official OpenAI search provenance", () => {
  it("saves only actual search citations and retains review classification", async () => {
    const output = {
      ...skillOutput(2),
      deliverable: "Source-backed opportunities; volume unavailable",
      evidence: [
        {
          classification: "Verified fact",
          claim: "Observed source",
          source: "https://example.org/source",
          collectedAt: "2026-12-23",
        },
      ],
      recommendations: [],
      blockers: [],
    };
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield {
          type: "response.output_item.done",
          item: {
            type: "web_search_call",
            status: "completed",
            action: {
              type: "search",
              sources: [{ type: "url", url: "https://example.org/source" }],
            },
          },
        };
        yield {
          type: "response.output_text.annotation.added",
          annotation: {
            type: "url_citation",
            url: "https://example.org/source",
            title: "Actual cited source",
          },
        };
        yield { type: "response.output_text.delta", delta: JSON.stringify(output) };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await executeStudioRun(client, input);
    expect(mocks.stream).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: [{ type: "web_search", search_context_size: "medium" }],
        include: ["web_search_call.action.sources"],
      }),
    );
    expect(mocks.rpc).toHaveBeenLastCalledWith(
      mocks.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _output: expect.objectContaining({
          research: expect.objectContaining({
            searchCalls: 1,
            sources: [{ url: "https://example.org/source", title: "Actual cited source" }],
            inputVersion: 1,
            outputVersion: 2,
          }),
          evidence: [expect.objectContaining({ classification: "Unverified assumption" })],
        }),
      }),
      expect.anything(),
    );
  });
  it("never parses or saves a filtered incomplete result", async () => {
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: '{"deliverable":"blocked"}' };
        yield {
          type: "response.incomplete",
          response: { status: "incomplete", incomplete_details: { reason: "content_filter" } },
        };
      })(),
    );
    await expect(executeStudioRun(client, input)).rejects.toThrow();
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenLastCalledWith(
      mocks.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _status: "failed",
        _output: expect.not.objectContaining({ deliverable: expect.anything() }),
      }),
      expect.anything(),
    );
  });
});
it("supplies approved keyword assignments to a campaign specialist", async () => {
  const c = "33333333-3333-4333-8333-333333333333";
  mocks.rpc.mockImplementation(async (_client: unknown, name: string) => {
    if (name === "seo_keyword_snapshot")
      return {
        keywords: [{ keyword: "approved chat", status: "approved", target_url: "/chatroom" }],
        clusters: [{ name: "Chat" }],
      };
    if (name === "seo_studio_begin_skill_run")
      return {
        ...run,
        inputs: JSON.stringify({ skills: originals, task: { dependencies: [], campaign_id: c } }),
      };
    return {};
  });
  mocks.stream.mockResolvedValue(
    (async function* () {
      yield {
        type: "response.output_text.delta",
        delta: JSON.stringify({
          ...skillOutput(2),
          deliverable: "Uses approved assignment",
          evidence: [],
          recommendations: [],
          blockers: [],
        }),
      };
      yield { type: "response.completed", response: { status: "completed" } };
    })(),
  );
  await executeStudioRun(client, input);
  expect(mocks.rpc).toHaveBeenCalledWith(
    client,
    "seo_keyword_snapshot",
    expect.objectContaining({ _campaign: c, _status: "approved" }),
    expect.anything(),
  );
  expect(mocks.stream.mock.calls[0]?.[0].input[0].content).toContain("approved chat");
  expect(mocks.stream.mock.calls[0]?.[0].input[0].content).toContain("/chatroom");
});

it.each([1, 2, 3, 4, 5, 6, 7])(
  "real execution path injects and saves assigned skills for agent %i",
  async (agent) => {
    mocks.rpc.mockImplementation(async (_client: unknown, name: string) =>
      name === "seo_studio_begin_skill_run" ? { ...run, agent } : {},
    );
    mocks.stream.mockResolvedValue(
      (async function* () {
        yield { type: "response.output_text.delta", delta: JSON.stringify(skillOutput(agent)) };
        yield { type: "response.completed", response: { status: "completed" } };
      })(),
    );
    await executeStudioRun(client, input);
    const assigned = assignedSkills(skillSchema.array().parse(originals), agent);
    for (const skill of assigned)
      expect(mocks.stream.mock.calls[0]?.[0].instructions).toContain(skill.instructions);
    expect(mocks.rpc).toHaveBeenLastCalledWith(
      mocks.service,
      "seo_studio_finish_run",
      expect.objectContaining({
        _output: expect.objectContaining({
          skills: assigned.map(({ slug, name, version, original_sha256 }) => ({
            slug,
            name,
            version,
            original_sha256,
          })),
        }),
      }),
      expect.anything(),
    );
  },
);
it("records the exact missing-credential cause without replay or output", async () => {
  const { GatewayError } = await import("@lovable.dev/ai-gateway");
  const error = Object.assign(
    new (class extends GatewayError {
      readonly code = "configuration_error" as const;
      readonly name = "ConfigurationError";
    })("LOVABLE_API_KEY is missing from the server environment."),
    { code: "configuration_error", outcome: "not_started" },
  );
  mocks.stream.mockRejectedValue(error);
  await expect(executeStudioRun(client, input)).rejects.toThrow("configuration prevented");
  expect(mocks.stream).toHaveBeenCalledTimes(1);
  expect(mocks.rpc).toHaveBeenLastCalledWith(
    mocks.service,
    "seo_studio_finish_run",
    expect.objectContaining({
      _status: "failed",
      _output: expect.objectContaining({
        diagnostic: expect.objectContaining({ configurationCause: "missing_server_credential" }),
        research: expect.objectContaining({ searchCalls: 0 }),
      }),
    }),
    expect.anything(),
  );
});
it("fails before inference when frozen skills are missing", async () => {
  mocks.rpc.mockResolvedValue({ ...run, inputs: JSON.stringify({ skills: originals.slice(1) }) });
  await expect(executeStudioRun(client, input)).rejects.toThrow("Inputs are saved");
  expect(mocks.stream).not.toHaveBeenCalled();
});
it("does not duplicate full skill text in task data", async () => {
  mocks.stream.mockResolvedValue(
    (async function* () {
      yield { type: "response.output_text.delta", delta: JSON.stringify(skillOutput(2)) };
      yield { type: "response.completed", response: { status: "completed" } };
    })(),
  );
  await executeStudioRun(client, input);
  const payload = mocks.stream.mock.calls[0]?.[0];
  for (const s of assignedSkills(skillSchema.array().parse(originals), 2)) {
    expect(payload.instructions).toContain(s.instructions);
    expect(payload.input[0].content).not.toContain(JSON.stringify(s.instructions));
  }
});
it("injects mandatory corrections and records blocked acceptance with exact safeguards", async () => {
  mocks.stream.mockResolvedValue(
    (async function* () {
      yield { type: "response.output_text.delta", delta: JSON.stringify(skillOutput(2)) };
      yield { type: "response.completed", response: { status: "completed" } };
    })(),
  );
  await executeStudioRun(client, input);
  expect(mocks.stream.mock.calls[0]?.[0].instructions).toContain(SKILL_SAFEGUARDS);
  expect(mocks.rpc).toHaveBeenLastCalledWith(
    mocks.service,
    "seo_studio_finish_run",
    expect.objectContaining({
      _status: "succeeded",
      _output: expect.objectContaining({
        acceptance: expect.objectContaining({
          status: "blocked",
          safeguards_version: SKILL_SAFEGUARDS_VERSION,
          cms_handoff: "draft-only",
          independent_review_required: true,
        }),
      }),
    }),
    expect.anything(),
  );
});
it("blocks malformed campaign/dependency context before inference instead of skipping it", async () => {
  mocks.rpc.mockResolvedValue({
    ...run,
    inputs: JSON.stringify({
      skills: originals,
      task: { dependencies: "invalid", campaign_id: "unknown" },
    }),
  });
  await expect(executeStudioRun(client, input)).rejects.toThrow("Inputs are saved");
  expect(mocks.stream).not.toHaveBeenCalled();
  expect(mocks.rpc).toHaveBeenLastCalledWith(
    mocks.service,
    "seo_studio_finish_run",
    expect.objectContaining({
      _status: "failed",
      _output: expect.objectContaining({
        acceptance: expect.objectContaining({ status: "blocked" }),
      }),
    }),
    expect.anything(),
  );
});
