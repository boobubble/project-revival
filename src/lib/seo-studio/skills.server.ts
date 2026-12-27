import { z } from "zod";
import { requireSeoAdmin, type SeoClient } from "@/lib/seo/seo.server";
import originals from "./skills/builtin.json";
import { skillSchema, skillSnapshotSchema, type skillSaveInput } from "./skills";
type SkillRpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
};
export async function loadSkillLibrary(client: SeoClient, page = 0) {
  await requireSeoAdmin(client);
  const { data, error } = await (client as unknown as SkillRpcClient).rpc(
    "seo_studio_skill_snapshot",
    { _page: page },
  );
  // Only a missing public contract permits a read-only packaged preview. Network,
  // permission and malformed-data failures never substitute for saved revisions.
  if (error) {
    if (error.code !== "PGRST202")
      throw new Error("Skill Library could not load. No agent may execute without saved skills.");
    return {
      skills: skillSchema.array().parse(originals),
      history: [],
      originals: skillSchema.array().parse(originals),
      installed: false,
      detail:
        "Read-only packaged skills. Database installation requires separate authorization; saving and skill-enabled execution are unavailable.",
    };
  }
  const saved = skillSnapshotSchema.parse(data);
  if (saved.skills.length !== 7 || new Set(saved.skills.map((s) => s.slug)).size !== 7)
    throw new Error("The saved seven-skill library is incomplete. Execution is unavailable.");
  return {
    ...saved,
    installed: true,
    detail: "Saved active revisions govern every new run.",
    originals: skillSchema.array().parse(originals),
  };
}
export async function saveSkillRevision(client: SeoClient, input: z.infer<typeof skillSaveInput>) {
  await requireSeoAdmin(client);
  const { data, error } = await (client as unknown as SkillRpcClient).rpc("seo_studio_skill_save", {
    _data: input,
  });
  if (error) {
    if (error.code === "PGRST202")
      throw new Error("Skill saving requires separately authorized database installation.");
    if (error.message.includes("skill_version_conflict"))
      throw new Error("A newer skill version exists. Reload before saving or restoring.");
    throw new Error("Skill revision could not be saved. Existing versions are unchanged.");
  }
  return z.object({ saved: z.literal(true), version: z.number().int().positive() }).parse(data);
}
