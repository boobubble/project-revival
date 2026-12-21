import { describe, it, expect, vi, afterEach } from "vitest";
import { installationTransport } from "@/lib/system/migration.server";
afterEach(() => vi.unstubAllEnvs());
function bind() {
  vi.stubEnv("YAARZO_INSTALLATION_MODE", "independent");
  vi.stubEnv("SUPABASE_URL", "https://aaaaaaaaaaaaaaaaaaaa.supabase.co");
  vi.stubEnv("YAARZO_INSTALLATION_PROJECT_REF", "aaaaaaaaaaaaaaaaaaaa");
  vi.stubEnv("YAARZO_INSTALLATION_MANAGEMENT_TOKEN", "test-only-permission-value");
}
describe("private target transport", () => {
  it("uses the private write-capable scoped endpoint with explicit read-only flag", async () => {
    bind();
    const fetcher = vi.fn().mockResolvedValue(Response.json([]));
    await installationTransport(fetcher)("SELECT 1", true);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      "https://api.supabase.com/v1/projects/aaaaaaaaaaaaaaaaaaaa/database/query",
    );
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({
      query: "SELECT 1",
      read_only: true,
    });
  });
  it("marks writes explicitly and never redirects", async () => {
    bind();
    const fetcher = vi.fn().mockResolvedValue(Response.json([]));
    await installationTransport(fetcher)("private-test-query", false);
    expect(JSON.parse(fetcher.mock.calls[0]?.[1].body).read_only).toBe(false);
    expect(fetcher.mock.calls[0]?.[1].redirect).toBe("error");
  });
  it("returns only a safe error when provider rejects an operation", async () => {
    bind();
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response("private-provider-error", { status: 403 }));
    await expect(installationTransport(fetcher)("SELECT 1", true)).rejects.toThrow("not confirmed");
  });
  it("refuses LIVE before sending any request", () => {
    bind();
    vi.stubEnv("SUPABASE_URL", "https://eryvhdthinvdhsbmvwyj.supabase.co");
    const fetcher = vi.fn();
    expect(() => installationTransport(fetcher)).toThrow("LIVE");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
