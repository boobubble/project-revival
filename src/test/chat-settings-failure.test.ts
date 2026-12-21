import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  settings: { data: null as unknown, error: null as unknown },
  blocks: { data: [] as unknown, error: null as unknown },
  config: { data: {} as unknown, error: null as unknown },
  defaults: { data: { dm_default_privacy: "everyone" }, error: null as unknown },
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const client = {
      from: (table: string) => {
        const result = table === "chat_user_settings" ? mock.settings : mock.blocks;
        return { select: () => ({ eq: () => ({ ...result, maybeSingle: async () => result }) }) };
      },
      rpc: async () => mock.config,
    };
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (handler: (input: unknown) => unknown) => () =>
        handler({ context: { supabase: client, userId: "verified-user" } }),
    };
    return builder;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ deleteCookie: vi.fn(), setCookie: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/chat/chat.server", () => ({
  GUEST_COOKIE: "guest",
  fail: vi.fn(),
  ipHash: vi.fn(),
  newGuestToken: vi.fn(),
  resolveActor: vi.fn(),
  rpc: vi.fn(),
  sha256Hex: vi.fn(),
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ single: async () => mock.defaults }) }) }),
  },
}));
import { getChatUserSettings } from "@/lib/chat/chat.functions";

beforeEach(() => {
  mock.settings = { data: null, error: null };
  mock.blocks = { data: [], error: null };
  mock.config = { data: {}, error: null };
  mock.defaults = { data: { dm_default_privacy: "everyone" }, error: null };
});
describe("privacy read failure isolation", () => {
  it("never turns a failed block-list read into an authoritative empty list", async () => {
    mock.blocks.error = { message: "Unavailable" };
    await expect(getChatUserSettings()).rejects.toThrow("Privacy settings are unavailable");
  });
  it("never substitutes everyone privacy when the saved settings query fails", async () => {
    mock.settings.error = { message: "Unavailable" };
    await expect(getChatUserSettings()).rejects.toThrow("Privacy settings are unavailable");
  });
});
