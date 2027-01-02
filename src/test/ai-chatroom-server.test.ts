// @vitest-environment node
import { beforeEach, describe, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  discover: vi.fn(),
  generate: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/system/configuration.server", () => ({ requireConfigurationAdmin: m.admin }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc } }));
vi.mock("@/lib/ai-social/providers.server", () => ({
  discover: m.discover,
  generateRoomText: m.generate,
  SocialProviderError: class extends Error {
    constructor(
      readonly code: string,
      readonly ambiguous = false,
    ) {
      super(code);
    }
  },
}));
import { changeRoom, loadRoomSnapshot, processRoomBatch } from "@/lib/ai-chatroom/room.server";
import { defaultRoomSettings } from "@/lib/ai-chatroom/contracts";
import { AI_ROOM_PROFILES } from "@/lib/ai-chatroom/profiles";
import type { SupabaseClient } from "@supabase/supabase-js";
const client = { rpc: m.rpc } as unknown as SupabaseClient;
beforeEach(() => {
  vi.resetAllMocks();
  m.admin.mockResolvedValue(undefined);
});
describe("admin enforcement and room batch", () => {
  it("checks configuration admin before reading or writing", async () => {
    m.admin.mockRejectedValue(new Error("denied"));
    await expect(loadRoomSnapshot(client)).rejects.toThrow("denied");
    await expect(changeRoom(client, { action: "pause" })).rejects.toThrow("denied");
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("does not enable an undiscovered model or substitute another", async () => {
    m.discover.mockResolvedValue(["other-model"]);
    await expect(
      changeRoom(client, {
        action: "settings",
        settings: { ...defaultRoomSettings, enabled: true },
      }),
    ).rejects.toThrow("exact model");
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("does not invoke any provider while disabled", async () => {
    m.rpc.mockResolvedValue({ data: { enabled: false, nextMs: null }, error: null });
    expect(await processRoomBatch()).toEqual({ processed: 0, nextMs: null });
    expect(m.generate).not.toHaveBeenCalled();
  });
  it("does not invent an AI responder when the enabled queue has no eligible claims", async () => {
    m.rpc.mockImplementation(async (name: string) => ({
      data: name === "ai_room_maintain" ? { enabled: true, nextMs: 40000 } : null,
      error: null,
    }));
    expect(await processRoomBatch()).toEqual({ processed: 0, nextMs: 40000 });
    expect(m.generate).not.toHaveBeenCalled();
    expect(m.rpc.mock.calls.filter((call) => call[0] === "ai_room_claim")).toHaveLength(2);
    expect(m.rpc.mock.calls.some((call) => call[0] === "ai_room_finish")).toBe(false);
  });
  it("takes at most two claims and forwards authoritative identity and usage", async () => {
    const c = {
      id: "11111111-1111-4111-8111-111111111111",
      kind: "message",
      source: "tum kaise ho?",
      history: [{ role: "user", content: "hello" }],
      profile: AI_ROOM_PROFILES[0],
      config: defaultRoomSettings,
    };
    let calls = 0;
    m.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "ai_room_maintain"
          ? { enabled: true, nextMs: 40000 }
          : name === "ai_room_claim"
            ? calls++ === 0
              ? c
              : null
            : { status: "completed" },
      error: null,
    }));
    m.generate.mockResolvedValue({
      text: "Main theek hoon!",
      inputTokens: 20,
      outputTokens: 10,
      firstTokenMs: 5,
      providerGenerationMs: 45,
    });
    expect(await processRoomBatch()).toEqual({ processed: 1, nextMs: 40000 });
    expect(m.rpc.mock.calls.filter((x) => x[0] === "ai_room_claim")).toHaveLength(2);
    expect(m.generate.mock.calls[0]![3]).toContain("Reply in Hinglish");
    expect(m.rpc).toHaveBeenCalledWith(
      "ai_room_finish",
      expect.objectContaining({
        _id: c.id,
        _error: null,
        _output: expect.objectContaining({ providerGenerationMs: 45 }),
      }),
    );
  });
  it("makes missing contracts explicit without demo saves", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "missing" } });
    await expect(loadRoomSnapshot(client)).rejects.toThrow("not installed");
  });
});
