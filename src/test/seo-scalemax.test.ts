// @vitest-environment node
import { beforeEach, describe, it, expect, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  configAdmin: vi.fn(),
  discover: vi.fn(),
  structured: vi.fn(),
  service: { rpc: vi.fn() },
}));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: m.admin }));
vi.mock("@/lib/system/configuration.server", () => ({ requireConfigurationAdmin: m.configAdmin }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: m.service }));
vi.mock("@/lib/ai-social/providers.server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  discover: m.discover,
  scaleMaxStructured: m.structured,
}));
import { scaleMaxSeoConfiguration, scaleMaxSeoStream } from "@/lib/seo-studio/scalemax.server";
const A = "11111111-1111-4111-8111-111111111111",
  R = "22222222-2222-4222-8222-222222222222";
const config = {
  feature: "seo",
  enabled: true,
  provider: "scalemax",
  model: "verified-id",
  inputPrice: 1,
  outputPrice: 1,
  dailyBudget: 1000000,
  monthlyBudget: 10000000,
  userDailyLimit: 10,
  maxTokens: 500,
  version: 1,
};
const caller = { rpc: vi.fn(), auth: { getUser: vi.fn() } };
const client = caller as unknown as SeoClient;
beforeEach(() => {
  vi.clearAllMocks();
  caller.rpc.mockImplementation(async (name: string) => ({
    data: name === "ai_social_snapshot" ? { master: true, configs: [config] } : { id: R },
    error: null,
  }));
  caller.auth.getUser.mockResolvedValue({ data: { user: { id: A } } });
  m.discover.mockResolvedValue(["verified-id"]);
  m.structured.mockResolvedValue({
    text: '{"deliverable":"Reviewed evidence"}',
    inputTokens: 10,
    outputTokens: 5,
  });
  m.service.rpc.mockResolvedValue({ data: { status: "completed" }, error: null });
});
describe("explicit ScaleMax SEO extension", () => {
  it("requires both original administrator checks before reading feature settings", async () => {
    m.admin.mockRejectedValueOnce(new Error("denied"));
    await expect(scaleMaxSeoConfiguration(client)).rejects.toThrow("denied");
    expect(caller.rpc).not.toHaveBeenCalled();
  });
  it("cannot use ScaleMax SEO from keys alone or disabled feature settings", async () => {
    caller.rpc.mockResolvedValue({
      data: { master: true, configs: [{ ...config, enabled: false }] },
      error: null,
    });
    await expect(
      scaleMaxSeoStream(client, "verified-id", "instructions", "content", {}),
    ).rejects.toThrow("disabled");
    expect(m.structured).not.toHaveBeenCalled();
  });
  it("enforces exact configured and discovered model before budget reservation", async () => {
    await expect(
      scaleMaxSeoStream(client, "different-id", "instructions", "content", {}),
    ).rejects.toThrow("exact");
    expect(caller.rpc.mock.calls.some((c) => c[0] === "ai_social_begin")).toBe(false);
  });
  it("retains original Studio events and independently accounts reserved usage", async () => {
    const stream = await scaleMaxSeoStream(client, "verified-id", "instructions", "content", {});
    const events = [];
    for await (const event of stream) events.push(event);
    expect(events).toEqual([
      { type: "response.output_text.delta", delta: '{"deliverable":"Reviewed evidence"}' },
      { type: "response.completed", response: { status: "completed" } },
    ]);
    expect(caller.rpc).toHaveBeenCalledWith("ai_social_begin", {
      _payload: expect.objectContaining({ feature: "seo", consent: true }),
    });
    expect(m.service.rpc).toHaveBeenCalledWith(
      "ai_social_finish",
      expect.objectContaining({
        _actor: A,
        _id: R,
        _output: expect.objectContaining({ inputTokens: 10, outputTokens: 5 }),
      }),
    );
  });
  it("does not advance when permissions change during provider execution", async () => {
    m.service.rpc.mockResolvedValue({ data: { status: "suppressed" }, error: null });
    await expect(
      scaleMaxSeoStream(client, "verified-id", "instructions", "content", {}),
    ).rejects.toThrow("permission changed");
  });
});
