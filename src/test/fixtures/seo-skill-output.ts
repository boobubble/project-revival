import originals from "@/lib/seo-studio/skills/builtin.json";
import { assignedSkills, skillSchema } from "@/lib/seo-studio/skills";
const skills = skillSchema.array().parse(originals);
export function skillOutput(agent: number) {
  const assigned = assignedSkills(skills, agent);
  return {
    deliverable: "Complete isolated deliverable; no measured claims",
    evidence: [],
    recommendations: [],
    blockers: [],
    skill_results: assigned.map((s) => ({
      slug: s.slug,
      version: s.version,
      sections: s.sections.map((heading) => ({
        heading,
        content: "Unavailable: requires independently collected evidence.",
      })),
      checks: s.criteria.map((criterion) => ({
        criterion,
        status: "blocked",
        evidence: "Independent acceptance not yet available.",
      })),
    })),
  };
}
