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
import { executeStudioRun, studioCommand, studioSnapshot } from "@/lib/seo-studio/studio.server";
const client = {} as SeoClient;
const input = {
  task_id: "11111111-1111-4111-8111-111111111111",
  version: 1,
  run_id: "22222222-2222-4222-8222-222222222222",
};
const run = { id: input.run_id, agent: 2, inputs: '{"objective":"Department test"}' };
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
