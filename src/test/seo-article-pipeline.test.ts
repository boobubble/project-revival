// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  rpc: vi.fn(),
  validate: vi.fn(),
  command: vi.fn(),
  snapshot: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: m.admin, seoRpc: m.rpc }));
vi.mock("@/lib/seo-studio/providers.server", () => ({ validateArticleSelection: m.validate }));
vi.mock("@/lib/seo-studio/studio.server", () => ({
  studioCommand: m.command,
  studioSnapshot: m.snapshot,
  executeStudioRun: m.execute,
}));
import { prepareArticle, continueArticle } from "@/lib/seo-studio/article.server";
const campaign = "11111111-1111-4111-8111-111111111111";
const recipe = {
  topic: "Safe communities",
  contentType: "SEO Blog Article" as const,
  provider: "anthropic" as const,
  model: "approved-claude",
  country: "IN" as const,
  language: "English",
  targetUrl: "",
};
const record = {
  id: campaign,
  campaign_id: campaign,
  kind: "brief",
  registry_key: "article-generator-input",
  country: "IN",
  language: "English",
  version: 1,
  body: recipe,
  reason: "request",
  created_at: "today",
  updated_at: "today",
};
function client() {
  const q = {
    select: () => q,
    eq: () => q,
    order: () => q,
    limit: async () => ({ data: [record], error: null }),
  };
  return { from: () => q } as unknown as SeoClient;
}
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
  m.validate.mockResolvedValue({ provider: recipe.provider, model: recipe.model });
  m.rpc.mockResolvedValue({ id: campaign });
  m.command.mockResolvedValue({});
  m.execute.mockResolvedValue({ saved: true });
  m.snapshot.mockResolvedValue({
    settings: { execution_enabled: true },
    runs: [],
    tasks: [2, 3, 4, 5, 7, 6, 1].map((agent) => ({
      id: String(agent),
      agent,
      version: 1,
      objective: "[Department pipeline] Assignment",
      status: "Assigned",
      dependencies: agent === 2 || agent === 3 ? [] : ["2"],
    })),
  });
});
it("one request reuses campaign, record and linked pipeline commands with no approval/publication", async () => {
  const result = await prepareArticle(client(), recipe);
  expect(result).toMatchObject({ campaign, completed: 2, status: "review" });
  expect(m.command.mock.calls.map((c) => c[1])).toEqual(["record", "pipeline"]);
  expect(m.execute.mock.calls.map((c) => c[1].task_id)).toEqual(["2", "3"]);
  expect(m.execute.mock.calls[0]?.[1].selection).toEqual({
    provider: "anthropic",
    model: "approved-claude",
  });
});
it("validates configuration before creating any campaign", async () => {
  m.validate.mockRejectedValue(new Error("Not configured"));
  await expect(prepareArticle(client(), recipe)).rejects.toThrow("Not configured");
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.execute).not.toHaveBeenCalled();
});
it("returns saved campaign identity after partial setup failure instead of replaying", async () => {
  m.command.mockRejectedValue(new Error("Pipeline unavailable"));
  expect(await prepareArticle(client(), recipe)).toMatchObject({
    campaign,
    status: "blocked",
    message: "Pipeline unavailable",
  });
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.execute).not.toHaveBeenCalled();
});
it("honors owner-disabled execution", async () => {
  m.snapshot.mockResolvedValue({ settings: { execution_enabled: false }, tasks: [], runs: [] });
  await expect(continueArticle(client(), campaign)).rejects.toThrow("Owner-enabled");
  expect(m.execute).not.toHaveBeenCalled();
});
it.each(["Review", "Submitted for Review", "Under Review"])(
  "does not advance the seven-agent pipeline past %s outputs",
  async (status) => {
    m.snapshot.mockResolvedValue({
      settings: { execution_enabled: true },
      runs: [],
      tasks: [2, 3, 4, 5, 7, 6, 1].map((agent) => ({
        id: String(agent),
        agent,
        version: 1,
        objective: "[Department pipeline] Assignment",
        status: agent === 2 ? status : "Assigned",
        dependencies: agent === 2 ? [] : ["2"],
      })),
    });
    expect(await continueArticle(client(), campaign)).toMatchObject({
      completed: 0,
      status: "review",
    });
    expect(m.execute).not.toHaveBeenCalled();
    expect(m.command).not.toHaveBeenCalled();
  },
);
it("stops on provider failure and never runs later agents or switches providers", async () => {
  m.execute.mockRejectedValue(new Error("Anthropic failed"));
  await expect(continueArticle(client(), campaign)).rejects.toThrow("Anthropic failed");
  expect(m.execute).toHaveBeenCalledTimes(1);
});
