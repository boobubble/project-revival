// @vitest-environment node
import { beforeEach, it, expect, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const m = vi.hoisted(() => ({ admin: vi.fn(), rpc: vi.fn(), command: vi.fn() }));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: m.admin, seoRpc: m.rpc }));
vi.mock("@/lib/seo-studio/studio.server", () => ({ studioCommand: m.command }));
import { loadKeywords, commandKeywords, createResearch } from "@/lib/seo/keywords.server";
import { remoteKeywordInput } from "@/lib/mcp/tools/keyword-research";
const client = { rpc: m.rpc } as unknown as SeoClient;
const campaign = "22222222-2222-4222-8222-222222222222";
const input = {
  campaign,
  search: "chat",
  status: "approved",
  page: 1,
  intent: "informational",
  priority: "P1",
  country: "IN",
  sort: "keyword",
  section: "keyword-bank",
};
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
});
it("refuses all keyword work before any privileged call for non-admins", async () => {
  m.admin.mockRejectedValue(new Error("Administrator access is required."));
  await expect(loadKeywords(client, input)).rejects.toThrow("Administrator");
  await expect(
    commandKeywords(client, {
      action: "submit",
      data: {
        campaign_id: campaign,
        id: "11111111-1111-4111-8111-111111111111",
        version: 1,
        reason: "Review",
      },
    }),
  ).rejects.toThrow("Administrator");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("sends filters and campaign isolation to the saved-data RPC", async () => {
  m.rpc.mockResolvedValue({});
  await loadKeywords(client, input);
  expect(m.rpc).toHaveBeenCalledWith(
    client,
    "seo_keyword_snapshot",
    expect.objectContaining({
      _campaign: campaign,
      _search: "chat",
      _status: "approved",
      _page: 1,
      _country: "IN",
    }),
    expect.anything(),
  );
});
it("reports ownership conflicts without claiming a save succeeded", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { message: "keyword_cannibalization" } });
  await expect(
    commandKeywords(client, {
      action: "map",
      data: {
        campaign_id: campaign,
        id: "11111111-1111-4111-8111-111111111111",
        version: 1,
        reason: "Map approved record",
        target_url: "/games",
      },
    }),
  ).rejects.toThrow("another URL");
});
it("creates a saved seven-agent research assignment without executing a run", async () => {
  m.command.mockResolvedValue({
    id: campaign,
    name: "Research",
    objective: "Saved objective",
    country: "IN",
    language: "en",
    priority: "P2",
    status: "Not Started",
    created_at: "2026-12-23",
    updated_at: "2026-12-23",
  });
  await createResearch(client, {
    name: "Research",
    seed_keywords: ["chat"],
    competitors: ["example.org"],
    country: "IN",
    language: "en",
    intent: "informational",
    discovery: "question",
  });
  expect(m.command.mock.calls.map((c) => c[1])).toEqual(["campaign", "pipeline"]);
  expect(m.command.mock.calls[0]?.[2].objective).toContain("example.org");
});
it("remote keyword submission cannot omit specialist task version", () => {
  expect(
    remoteKeywordInput.safeParse({ campaign_id: campaign, reason: "Source evidence", keywords: [] })
      .success,
  ).toBe(false);
});
