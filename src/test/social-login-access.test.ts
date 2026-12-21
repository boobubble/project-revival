import { describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  read: vi.fn(async () => ({ checked: true, providers: [], callbackUrl: null })),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (handler: (input: unknown) => unknown) => handler,
    };
    return builder;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/social-login.server", () => ({ readProviderAvailability: mock.read }));
import { getAdminSocialLogin } from "@/lib/social-login.functions";
const call = getAdminSocialLogin as unknown as (input: {
  context: { supabase: { rpc: ReturnType<typeof vi.fn> } };
}) => Promise<{ canConfigure: boolean }>;
describe("social login administrator boundary", () => {
  it("refuses normal users before reading provider state", async () => {
    mock.read.mockClear();
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(call({ context: { supabase: { rpc } } })).rejects.toThrow("Administrator access");
    expect(rpc).toHaveBeenCalledWith("current_user_has_role", { _role: "admin" });
    expect(mock.read).not.toHaveBeenCalled();
  });
  it("fails closed on a role error", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: { message: "denied" } });
    await expect(call({ context: { supabase: { rpc } } })).rejects.toThrow("Administrator access");
  });
  it("permits admin reads but never pretends unsupported configuration is available", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(call({ context: { supabase: { rpc } } })).resolves.toMatchObject({
      canConfigure: false,
    });
  });
});
