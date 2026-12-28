// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { SeoClient } from "@/lib/seo/seo.server";
import originals from "@/lib/seo-studio/skills/builtin.json";
const m = vi.hoisted(() => ({ admin: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/seo/seo.server", () => ({ requireSeoAdmin: m.admin }));
import { loadSkillLibrary, saveSkillRevision } from "@/lib/seo-studio/skills.server";
import { skillSaveInput } from "@/lib/seo-studio/skills";
const client = { rpc: m.rpc } as unknown as SeoClient;
beforeEach(() => {
  vi.clearAllMocks();
  m.admin.mockResolvedValue(undefined);
});
it("denies skill reads and writes before accessing the database", async () => {
  m.admin.mockRejectedValue(new Error("Administrator required"));
  await expect(loadSkillLibrary(client)).rejects.toThrow("Administrator");
  await expect(
    saveSkillRevision(client, skillSaveInput.parse({ ...originals[0], reason: "Review" })),
  ).rejects.toThrow("Administrator");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("never displays packaged originals as installed records when the contract is absent", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Missing" } });
  const r = await loadSkillLibrary(client);
  expect(r.installed).toBe(false);
  expect(r.skills).toHaveLength(0);
  expect(r.originals).toHaveLength(7);
  expect(r.detail).toContain("execution are unavailable");
});
it.each(["PGRST000", "42883"])("does not substitute originals on error %s", async (code) => {
  m.rpc.mockResolvedValue({ data: null, error: { code, message: "Failure" } });
  await expect(loadSkillLibrary(client)).rejects.toThrow("could not load");
});
it("distinguishes permission denial without substituting originals", async () => {
  m.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Denied" } });
  await expect(loadSkillLibrary(client)).rejects.toThrow("Administrator access");
});
it("returns a real empty library without fabricating installed skills", async () => {
  m.rpc.mockResolvedValue({ data: { skills: [], history: [] }, error: null });
  const result = await loadSkillLibrary(client);
  expect(result.skills).toEqual([]);
  expect(result.detail).toContain("No saved skills");
});
it("loads exact current revisions and paginated history", async () => {
  m.rpc.mockResolvedValue({ data: { skills: originals, history: [] }, error: null });
  expect((await loadSkillLibrary(client, 2)).installed).toBe(true);
  expect(m.rpc).toHaveBeenCalledWith("seo_studio_skill_snapshot", { _page: 2 });
});
it("rejects incomplete saved libraries", async () => {
  m.rpc.mockResolvedValue({ data: { skills: originals.slice(1), history: [] }, error: null });
  await expect(loadSkillLibrary(client)).rejects.toThrow("incomplete");
});
it("reports stale saves without retrying", async () => {
  m.rpc.mockResolvedValue({
    data: null,
    error: { code: "P0001", message: "skill_version_conflict" },
  });
  await expect(
    saveSkillRevision(client, skillSaveInput.parse({ ...originals[0], reason: "Review" })),
  ).rejects.toThrow("newer skill");
  expect(m.rpc).toHaveBeenCalledTimes(1);
});
