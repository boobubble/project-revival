import { z } from "zod";
import { requireSeoAdmin, seoRpc, type SeoClient } from "@/lib/seo/seo.server";
import originals from "./skills/builtin.json";
import { skillSchema, skillSnapshotSchema, type skillSaveInput } from "./skills";
export async function loadSkillLibrary(client: SeoClient) {
  await requireSeoAdmin(client);
  try {
    const saved = await seoRpc(client, "seo_studio_skill_snapshot", {}, skillSnapshotSchema);
    return {
      ...saved,
      installed: true,
      detail: "Saved active revisions govern every new run.",
      originals: skillSchema.array().parse(originals),
    };
  } catch (error) {
    // Only an absent contract permits read-only packaged preview; all other errors fail closed.
    if (
      !(error instanceof Error) ||
      !/PGRST202|Could not find the function|does not exist/.test(error.message)
    )
      throw error;
    return {
      skills: skillSchema.array().parse(originals),
      history: [],
      originals: skillSchema.array().parse(originals),
      installed: false,
      detail:
        "Read-only packaged skills. Database installation requires separate authorization; saving and skill-enabled execution are unavailable.",
    };
  }
}
export async function saveSkillRevision(client: SeoClient, input: z.infer<typeof skillSaveInput>) {
  await requireSeoAdmin(client);
  return seoRpc(client, "seo_studio_skill_save", { _data: input }, z.unknown());
}
