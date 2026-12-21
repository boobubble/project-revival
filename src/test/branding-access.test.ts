import { describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const b = {
      middleware: () => b,
      handler: (h: (i: unknown) => unknown) => (i: unknown) => h(i),
    };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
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
  it("allows verified admin previews but never claims saving exists", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    await expect(call({ context: { supabase: { rpc } } })).resolves.toEqual(
      expect.objectContaining({ canPreview: true, canSave: false }),
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
