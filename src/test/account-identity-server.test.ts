// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), signin: vi.fn(), create: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc } }));
vi.mock("@supabase/supabase-js", () => ({ createClient: m.create }));
import { usernameAvailability, usernameLogin } from "@/lib/auth/identity.server";
beforeEach(() => { vi.clearAllMocks(); m.create.mockReturnValue({ auth: { signInWithPassword: m.signin } }); });
describe("private username authentication", () => {
  it("returns only an availability boolean, never an account ID or email", async () => {
    m.rpc.mockResolvedValue({ data: true, error: null });
    expect(await usernameAvailability("RASHMI_123")).toEqual({ available: true });
    expect(m.rpc).toHaveBeenCalledWith("yaarzo_private_username_available", { _username: "rashmi_123" });
  });
  it("validates username before any privileged lookup", async () => { await expect(usernameAvailability("ADMIN")).rejects.toThrow(); expect(m.rpc).not.toHaveBeenCalled(); });
  it("never treats lookup errors as a successful login", async () => { m.rpc.mockResolvedValue({ data: null, error: { message: "private failure" } }); expect(await usernameLogin({ identifier: "rashmi", password: "wrong" })).toEqual({ ok: false, message: "Sign-in is unavailable. Please retry." }); expect(m.signin).not.toHaveBeenCalled(); });
  it("gives unknown users and wrong passwords the same error without private email", async () => {
    m.signin.mockResolvedValue({ data: { session: null }, error: { message: "secret detail" } });
    m.rpc.mockResolvedValue({ data: null, error: null });
    const unknown = await usernameLogin({ identifier: "unknown", password: "wrong" });
    m.rpc.mockResolvedValue({ data: "private@example.com", error: null });
    const wrong = await usernameLogin({ identifier: "rashmi", password: "wrong" });
    expect(unknown).toEqual(wrong); expect(JSON.stringify(wrong)).not.toContain("private@example.com"); expect(JSON.stringify(wrong)).not.toContain("secret detail");
  });
  it("returns only session tokens on successful password verification", async () => {
    m.rpc.mockResolvedValue({ data: "private@example.com", error: null });
    m.signin.mockResolvedValue({ data: { session: { access_token: "test-access", refresh_token: "test-refresh", user: { email: "private@example.com" } } }, error: null });
    const result = await usernameLogin({ identifier: "RASHMI", password: "secret12" });
    expect(m.signin).toHaveBeenCalledWith({ email: "private@example.com", password: "secret12" });
    expect(result).toEqual({ ok: true, access_token: "test-access", refresh_token: "test-refresh" });
  });
});
