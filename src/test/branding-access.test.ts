import { describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = {
      middleware: () => b,
      inputValidator: () => b,
      handler: (h: (i: unknown) => unknown) => (i: unknown) => h(i),
    };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
      }),
    }),
  },
}));
import { getBrandingAccess } from "@/lib/branding.functions";
const call = getBrandingAccess as unknown as (input: {
  context: { supabase: { rpc: ReturnType<typeof vi.fn> } };
}) => Promise<{ canPreview: boolean; canSave: boolean }>;
describe("branding administrator boundary", () => {
  it("refuses a normal user", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(call({ context: { supabase: { rpc } } })).rejects.toThrow("Administrator access");
    expect(rpc).toHaveBeenCalledWith("current_user_has_role", { _role: "admin" });
  });
  it("fails closed on role-service error", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: { message: "denied" } });
    await expect(call({ context: { supabase: { rpc } } })).rejects.toThrow("Administrator access");
  });
  it("lets a verified admin preview and save, reporting the built-in logo when none is saved", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(call({ context: { supabase: { rpc } } })).resolves.toEqual(
      expect.objectContaining({
        canPreview: true,
        canSave: true,
        logo: { custom: false, version: 0 },
      }),
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
