import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: mock.session } },
}));
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ client: (handler: unknown) => handler }),
}));
import { attachSupabaseAuth } from "@/lib/auth-attacher";
const attach = attachSupabaseAuth as unknown as (input: {
  next: (input: { headers: Record<string, string> }) => Promise<void>;
}) => Promise<void>;
beforeEach(() => vi.clearAllMocks());
describe("current-session bearer attachment", () => {
  it("uses the refreshed token for each request rather than retaining an old one", async () => {
    mock.session.mockResolvedValueOnce({ data: { session: { access_token: "test-token-one" } } });
    mock.session.mockResolvedValueOnce({ data: { session: { access_token: "test-token-two" } } });
    const next = vi.fn(async () => {});
    await attach({ next });
    await attach({ next });
    expect(next).toHaveBeenNthCalledWith(1, {
      headers: { Authorization: "Bearer test-token-one" },
    });
    expect(next).toHaveBeenNthCalledWith(2, {
      headers: { Authorization: "Bearer test-token-two" },
    });
  });
  it("never attaches a bearer for a signed-out session", async () => {
    mock.session.mockResolvedValue({ data: { session: null } });
    const next = vi.fn(async () => {});
    await attach({ next });
    expect(next).toHaveBeenCalledWith({ headers: {} });
  });
});
