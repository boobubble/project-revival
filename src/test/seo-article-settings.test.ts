// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
const m = vi.hoisted(() => ({ admin: vi.fn(), commit: vi.fn(), table: vi.fn() }));
vi.mock("@/lib/system/configuration.server", () => ({
  requireConfigurationAdmin: m.admin,
  commit: m.commit,
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.table } }));
import {
  readArticleModelSettings,
  saveArticleModelSettings,
} from "@/lib/system/article-provider.server";
const client = {} as SeoClient;
const settings = {
  provider: "openai" as const,
  models: ["approved-openai"],
  defaultModel: "approved-openai",
  expectedVersion: 4,
  confirm: true as const,
};
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
  m.commit.mockResolvedValue({ ok: true });
});
it("denies all settings reads/writes before privileged access", async () => {
  m.admin.mockRejectedValue(new Error("Configuration administrator required"));
  await expect(readArticleModelSettings(client, "openai")).rejects.toThrow("administrator");
  await expect(saveArticleModelSettings(client, "actor", settings)).rejects.toThrow(
    "administrator",
  );
  expect(m.table).not.toHaveBeenCalled();
  expect(m.commit).not.toHaveBeenCalled();
});
it("reuses versioned audited integration settings and never writes API keys", async () => {
  await saveArticleModelSettings(client, "actor", settings);
  expect(m.commit).toHaveBeenCalledWith(
    "actor",
    "save_integration",
    "seo_article_openai",
    { enabled: true, models: ["approved-openai"], defaultModel: "approved-openai" },
    4,
    "pending",
  );
});
it("rejects a default outside the model list and missing replacement consent", async () => {
  await expect(
    saveArticleModelSettings(client, "actor", { ...settings, defaultModel: "other" }),
  ).rejects.toThrow("Default model");
  await expect(
    saveArticleModelSettings(client, "actor", {
      ...settings,
      confirm: false,
    } as unknown as typeof settings),
  ).rejects.toThrow();
  expect(m.commit).not.toHaveBeenCalled();
});
