import { describe, it, expect, vi, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  requireInitialOwner,
  bootstrapInitialAdministrator,
} from "@/lib/system/first-admin.server";
const owner = "11111111-1111-4111-8111-111111111111";
function client(
  user: { id: string; email_confirmed_at?: string; is_anonymous?: boolean } | null,
  error: unknown = null,
) {
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error }) },
  } as unknown as SupabaseClient<Database>;
}
function bind() {
  vi.stubEnv("YAARZO_INSTALLATION_MODE", "independent");
  vi.stubEnv("YAARZO_INSTALL_OWNER_USER_ID", owner);
}
afterEach(() => vi.unstubAllEnvs());
describe("server-side first administrator access", () => {
  it("rejects no authenticated account", async () => {
    bind();
    await expect(requireInitialOwner(client(null), owner)).rejects.toThrow("Sign in");
  });
  it("rejects an Auth service error", async () => {
    bind();
    await expect(
      requireInitialOwner(
        client({ id: owner, email_confirmed_at: "verified" }, { message: "invalid token" }),
        owner,
      ),
    ).rejects.toThrow("Sign in");
  });
  it("rejects guest/anonymous Auth sessions", async () => {
    bind();
    await expect(
      requireInitialOwner(
        client({ id: owner, is_anonymous: true, email_confirmed_at: "verified" }),
        owner,
      ),
    ).rejects.toThrow("Sign in");
  });
  it("rejects a different validated identity", async () => {
    bind();
    await expect(
      requireInitialOwner(client({ id: "other", email_confirmed_at: "verified" }), owner),
    ).rejects.toThrow("Sign in");
  });
  it("rejects an ordinary signed-in user not bound by hosting", async () => {
    bind();
    await expect(
      requireInitialOwner(client({ id: "other", email_confirmed_at: "verified" }), "other"),
    ).rejects.toThrow("Only");
  });
  it("does not elevate an unconfirmed owner", async () => {
    bind();
    await expect(requireInitialOwner(client({ id: owner }), owner)).rejects.toThrow("Confirm");
  });
  it("accepts only the confirmed authenticated hosting owner", async () => {
    bind();
    await expect(
      requireInitialOwner(client({ id: owner, email_confirmed_at: "verified" }), owner),
    ).resolves.toBeUndefined();
  });
  it("does not provision roles while the package is unverified", async () => {
    bind();
    await expect(bootstrapInitialAdministrator(owner)).rejects.toThrow("Complete and verify");
  });
});
