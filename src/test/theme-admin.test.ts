import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ upsert: vi.fn(), from: vi.fn(), read: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = { middleware: () => b, inputValidator: () => b, handler: (h: unknown) => h };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn(), getCookie: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mock.from } }));
vi.mock("@/lib/themes.server", () => ({ readThemeDefaults: mock.read }));
import { saveAdminThemeDefaults } from "@/lib/themes.functions";
const save = saveAdminThemeDefaults as unknown as (input: {
  data: { public: string; application: string };
  context: { supabase: { rpc: ReturnType<typeof vi.fn> }; userId: string };
}) => Promise<unknown>;
beforeEach(() => {
  vi.clearAllMocks();
  mock.from.mockReturnValue({ upsert: mock.upsert });
  mock.upsert.mockResolvedValue({ error: null });
});
describe("admin theme defaults", () => {
  it("refuses a normal user before any configuration write", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(
      save({
        data: { public: "light", application: "dark" },
        context: { supabase: { rpc }, userId: "user" },
      }),
    ).rejects.toThrow("Administrator access");
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("saves both defaults together without touching personal settings", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(
      save({
        data: { public: "light", application: "dark" },
        context: { supabase: { rpc }, userId: "admin" },
      }),
    ).resolves.toMatchObject({ saved: true });
    expect(mock.from).toHaveBeenCalledExactlyOnceWith("social_configuration");
    expect(mock.upsert).toHaveBeenCalledWith(
      [
        { key: "yaarzo_public_theme_light", value: true, updated_by: "admin" },
        { key: "yaarzo_application_theme_light", value: false, updated_by: "admin" },
      ],
      { onConflict: "key" },
    );
  });
  it("does not acknowledge a failed configuration write", async () => {
    mock.upsert.mockResolvedValue({ error: { message: "denied" } });
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(
      save({
        data: { public: "dark", application: "light" },
        context: { supabase: { rpc }, userId: "admin" },
      }),
    ).rejects.toThrow("could not be saved");
  });
});
