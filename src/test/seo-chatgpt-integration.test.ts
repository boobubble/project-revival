// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToolContext } from "@lovable.dev/mcp-js";
import { consentRedirect } from "@/lib/mcp/consent";
import { uniqueSources, researchMetadata } from "@/lib/seo-studio/research";
const m = vi.hoisted(() => ({ admin: vi.fn(), create: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/seo/seo.server", () => ({
  requireSeoAdmin: m.admin,
  seoRpc: vi.fn(),
  loadContentDetail: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: m.create }));
import { supabaseForUser } from "@/lib/mcp/supabase";
import { studioConnection } from "@/lib/seo-studio/connection.server";
import { remoteEvidence } from "@/lib/mcp/tools/save-evidence";
const client = {} as Parameters<typeof studioConnection>[0];
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
  m.create.mockReturnValue(client);
  vi.stubGlobal("fetch", m.fetch);
});
describe("ChatGPT integration security and provenance", () => {
  it("refuses anonymous MCP callers before any database client", async () => {
    await expect(supabaseForUser(new ToolContext(undefined))).rejects.toThrow("OAuth");
    expect(m.create).not.toHaveBeenCalled();
  });
  it("refuses a password session without the OAuth client claim", async () => {
    const ctx = new ToolContext({
      type: "oauth",
      principal: {
        issuer: "https://project.supabase.co/auth/v1",
        resource: "https://yaarzo.com/mcp",
        acceptedAudiences: ["authenticated"],
        scopes: [],
        sub: "member",
        claims: { sub: "member" },
      },
      bearer: { token: "test-session" },
    });
    await expect(supabaseForUser(ctx)).rejects.toThrow("OAuth");
    expect(m.create).not.toHaveBeenCalled();
  });
  it("preserves caller identity and refuses non-administrators", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-public");
    const ctx = new ToolContext({
      type: "oauth",
      principal: {
        issuer: "https://project.supabase.co/auth/v1",
        resource: "https://yaarzo.com/mcp",
        acceptedAudiences: ["authenticated"],
        scopes: [],
        sub: "member",
        clientId: "oauth-client",
        claims: { sub: "member", client_id: "oauth-client" },
      },
      bearer: { token: "test-oauth" },
    });
    m.admin.mockRejectedValue(new Error("Administrator access is required."));
    await expect(supabaseForUser(ctx)).rejects.toThrow("Administrator");
    expect(m.create).toHaveBeenCalledWith(
      "https://project.supabase.co",
      "test-public",
      expect.objectContaining({ global: { headers: { Authorization: "Bearer test-oauth" } } }),
    );
  });
  it("never reports a configured API key as a connected ChatGPT session", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-only");
    m.fetch.mockResolvedValue({ ok: false });
    const status = await studioConnection(client);
    expect(status).toMatchObject({
      configured: true,
      status: "Not Connected",
      oauthReady: false,
      authenticated: false,
      operational: false,
    });
  });
  it("fails connection checks closed on discovery errors", async () => {
    m.fetch.mockRejectedValue(new Error("unavailable"));
    expect(await studioConnection(client)).toMatchObject({ oauthReady: false, operational: false });
  });
  it("deduplicates citation sources and refuses unsafe source links", () => {
    expect(
      uniqueSources([
        { url: "https://example.org/page", title: "Evidence" },
        { url: "https://example.org/page", title: "Evidence" },
        { url: "javascript:alert(1)", title: "Unsafe" },
        { url: "http://127.0.0.1/private", title: "Private" },
      ]),
    ).toEqual([{ url: "https://example.org/page", title: "Evidence" }]);
  });
  it("saves exact input/output versions, source date and no fabricated retry history", () => {
    expect(
      researchMetadata({
        runId: "run",
        taskId: "task",
        agent: 2,
        version: 3,
        date: "2026-12-23T13:00:00Z",
        sources: [],
        searches: 0,
        status: "succeeded",
      }),
    ).toMatchObject({
      inputVersion: 3,
      outputVersion: 4,
      researchDate: "2026-12-23T13:00:00Z",
      sources: [],
      applicationRetries: [],
      model: "openai/gpt-6.1-sol",
    });
  });
  it("rejects research submissions without task/version/source-date provenance", () => {
    expect(
      remoteEvidence.safeParse({
        campaign_id: "11111111-1111-4111-8111-111111111111",
        evidence_summary: "Invented metrics",
      }).success,
    ).toBe(false);
  });
  it("rejects an unsafe OAuth redirect and enforces registered redirect", () => {
    expect(() => consentRedirect("javascript:alert(1)")).toThrow();
    expect(() =>
      consentRedirect("https://evil.example/callback", "https://chatgpt.com/callback"),
    ).toThrow();
    expect(
      consentRedirect("https://chatgpt.com/callback?code=example", "https://chatgpt.com/callback"),
    ).toBe("https://chatgpt.com/callback?code=example");
  });
});
