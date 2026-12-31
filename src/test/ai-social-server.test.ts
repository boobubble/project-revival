// @vitest-environment node
import { beforeEach, describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  configAdmin: vi.fn(),
  generate: vi.fn(),
  status: vi.fn(),
  service: { rpc: vi.fn() },
}));
vi.mock("@/lib/social/social.server", () => ({ requirePlatformAdmin: m.admin }));
vi.mock("@/lib/system/configuration.server", () => ({ requireConfigurationAdmin: m.configAdmin }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: m.service }));
vi.mock("@/lib/ai-social/providers.server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateText: m.generate,
  connectionStatus: m.status,
}));
import {
  generateSocial,
  saveCommand,
  loadSnapshot,
  testProviders,
  scheduledTick,
} from "@/lib/ai-social/social.server";
import { SocialProviderError } from "@/lib/ai-social/providers.server";
const A = "11111111-1111-4111-8111-111111111111",
  R = "22222222-2222-4222-8222-222222222222";
const config = {
  feature: "poetry",
  provider: "scalemax",
  model: "real-id",
  enabled: true,
  inputPrice: 1,
  outputPrice: 1,
  dailyBudget: 1000000,
  monthlyBudget: 10000000,
  userDailyLimit: 10,
  maxTokens: 500,
  version: 1,
};
const input = {
  feature: "poetry" as const,
  prompt: "Friendship poem",
  language: "Hindi" as const,
  tone: "Friendly",
  category: "Short poetry",
  variations: 1,
  requestId: R,
  consent: true as const,
  profileId: null,
  conversationId: null,
  sourceId: null,
};
const caller = { rpc: vi.fn() };
const client = caller as unknown as SupabaseClient<Database>;
beforeEach(() => {
  vi.clearAllMocks();
  caller.rpc.mockResolvedValue({
    data: { existing: false, id: R, config, history: [], persona: "", conversationId: null },
    error: null,
  });
  m.service.rpc.mockResolvedValue({
    data: {
      status: "completed",
      draftIds: [R],
      variations: ["Friendship poem"],
      sent: false,
      conversationId: null,
    },
    error: null,
  });
  m.generate.mockResolvedValue({
    variations: ["Friendship poem"],
    inputTokens: 10,
    outputTokens: 5,
  });
  m.status.mockResolvedValue({ connected: true, models: ["real-id"] });
});
describe("caller-bound social AI service", () => {
  it("uses caller-scoped reservation and service-only completion bound to verified actor", async () => {
    expect(await generateSocial(client, A, input)).toMatchObject({ status: "completed" });
    expect(caller.rpc).toHaveBeenCalledWith("ai_social_begin", { _payload: input });
    expect(m.service.rpc).toHaveBeenCalledWith(
      "ai_social_finish",
      expect.objectContaining({
        _actor: A,
        _id: R,
        _output: expect.objectContaining({ inputTokens: 10, language: "Hindi" }),
      }),
    );
    expect(m.generate).toHaveBeenCalledWith(
      "scalemax",
      "real-id",
      expect.stringContaining("Friendship poem"),
      expect.any(String),
      500,
    );
  });
  it("does not call a provider when an existing request is ambiguous", async () => {
    caller.rpc.mockResolvedValue({
      data: { existing: true, id: R, status: "unknown", result: null },
      error: null,
    });
    expect(await generateSocial(client, A, input)).toEqual({ status: "unknown" });
    expect(m.generate).not.toHaveBeenCalled();
  });
  it("fails closed on missing development contracts instead of simulating data", async () => {
    caller.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
    await expect(generateSocial(client, A, input)).rejects.toThrow("not installed");
    expect(m.generate).not.toHaveBeenCalled();
  });
  it("retains reservations for ambiguous provider failures without replay", async () => {
    m.generate.mockRejectedValue(new SocialProviderError("timeout", true));
    await expect(generateSocial(client, A, input)).rejects.toThrow("timeout");
    expect(m.service.rpc).toHaveBeenCalledWith(
      "ai_social_finish",
      expect.objectContaining({ _actor: A, _error: "timeout", _ambiguous: true }),
    );
    expect(m.generate).toHaveBeenCalledTimes(1);
  });
  it("releases definite provider rejection through the durable service function", async () => {
    m.generate.mockRejectedValue(new SocialProviderError("authentication", false));
    await expect(generateSocial(client, A, input)).rejects.toThrow("authentication");
    expect(m.service.rpc).toHaveBeenCalledWith(
      "ai_social_finish",
      expect.objectContaining({ _error: "authentication", _ambiguous: false }),
    );
  });
  it("requires admin authorization before feed generation", async () => {
    m.admin.mockRejectedValueOnce(new Error("denied"));
    await expect(generateSocial(client, A, { ...input, feature: "feed" })).rejects.toThrow(
      "denied",
    );
    expect(caller.rpc).not.toHaveBeenCalled();
  });
  it("requires configuration admin and verified exact model before enabling", async () => {
    m.status.mockResolvedValue({ connected: true, models: ["different-id"] });
    await expect(
      saveCommand(client, {
        action: "config",
        config: { ...config, feature: "poetry", provider: "scalemax" },
      }),
    ).rejects.toThrow("exact model");
    expect(m.configAdmin).toHaveBeenCalledWith(client);
    expect(caller.rpc).not.toHaveBeenCalled();
  });
  it("requires configuration administration for master and schedule commands", async () => {
    m.configAdmin.mockRejectedValueOnce(new Error("denied"));
    await expect(
      saveCommand(client, { action: "master", enabled: false, version: 1 }),
    ).rejects.toThrow("denied");
    expect(caller.rpc).not.toHaveBeenCalled();
    m.configAdmin.mockRejectedValueOnce(new Error("denied"));
    await expect(
      saveCommand(client, {
        action: "schedule",
        id: R,
        prompt: "Scheduled draft",
        language: "English",
        intervalHours: 24,
        enabled: true,
        version: 0,
      }),
    ).rejects.toThrow("denied");
    expect(m.configAdmin).toHaveBeenCalledTimes(2);
    expect(caller.rpc).not.toHaveBeenCalled();
  });
  it("denies admin snapshots before private reads", async () => {
    m.admin.mockRejectedValueOnce(new Error("denied"));
    await expect(loadSnapshot(client, true, null)).rejects.toThrow("denied");
    expect(caller.rpc).not.toHaveBeenCalled();
  });
  it("checks both admin boundaries before connection discovery", async () => {
    m.configAdmin.mockRejectedValueOnce(new Error("denied"));
    await expect(testProviders(client)).rejects.toThrow("denied");
    expect(m.status).not.toHaveBeenCalled();
  });
  it("does not start scheduled generation when no due job is claimed", async () => {
    m.service.rpc.mockResolvedValue({ data: null, error: null });
    expect(await scheduledTick()).toEqual({ processed: 0 });
    expect(m.generate).not.toHaveBeenCalled();
  });
});
