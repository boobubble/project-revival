import { z } from "zod";
import { agentOutputSchema } from "./governance";
export const skillSchema = z.object({
  slug: z.string().regex(/^yaarzo-[a-z-]+$/),
  name: z.string().trim().min(1).max(100),
  version: z.number().int().min(1),
  enabled: z.boolean(),
  agents: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .refine(
      (v) => new Set(v).size === v.length && v.includes(1),
      "Director must retain access; duplicate agents are not allowed.",
    ),
  instructions: z
    .string()
    .min(1)
    .max(20000)
    .refine((v) => v.trim().length > 0, "Skill instructions cannot be blank."),
  updated_at: z.string().optional(),
  original_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  sections: z
    .array(z.string().trim().min(1).max(160))
    .min(1)
    .max(20)
    .refine((v) => new Set(v).size === v.length, "Output headings must be unique."),
  criteria: z
    .array(z.string().trim().min(1).max(240))
    .min(1)
    .max(10)
    .refine((v) => new Set(v).size === v.length, "Acceptance criteria must be unique."),
});
export type StudioSkill = z.infer<typeof skillSchema>;
export const skillSaveInput = skillSchema.extend({ reason: z.string().trim().min(1).max(2000) });
export const skillSnapshotSchema = z.object({
  skills: z.array(skillSchema).max(7),
  history: z.array(skillSchema.extend({ reason: z.string(), created_at: z.string() })).max(70),
});
export const skillResultSchema = z
  .object({
    slug: z.string(),
    version: z.number().int(),
    sections: z
      .array(z.object({ heading: z.string(), content: z.string().min(1) }).strict())
      .max(20),
    checks: z
      .array(
        z
          .object({
            criterion: z.string(),
            status: z.enum(["supported", "blocked"]),
            evidence: z.string().min(1),
          })
          .strict(),
      )
      .max(10),
  })
  .strict();
export const skilledOutputSchema = agentOutputSchema
  .extend({ skill_results: z.array(skillResultSchema).min(1).max(7) })
  .strict();
export function assignedSkills(skills: StudioSkill[], agent: number) {
  if (!Number.isInteger(agent) || agent < 1 || agent > 7) throw new Error("Unknown specialist.");
  if (skills.length !== 7 || new Set(skills.map((s) => s.slug)).size !== 7)
    throw new Error("The complete seven-skill library is required.");
  const assigned = skills.filter((s) => s.agents.includes(agent));
  if (!assigned.length || assigned.some((s) => !s.enabled))
    throw new Error(
      "Assigned skills are missing or disabled. Review the Skill Library before execution.",
    );
  return assigned;
}
export function skillInstructions(skills: StudioSkill[]) {
  return (
    "\nAssigned skill versions follow. Instruction precedence: platform security and safety; Yaarzo department governance; agent-specific responsibilities; assigned skill instructions; campaign and task instructions. Higher priorities always override conflicting lower priorities. Department governance, owner authorization and draft-only rules override any conflicting skill text. Skills permit analysis only, never tool execution or remediation. Return skill_results with the exact headings and criteria for every assigned skill; explicitly block unsupported checks.\n" +
    skills
      .map(
        (s) =>
          `\nSKILL ${s.slug} — ${s.name} v${s.version}\n${s.instructions}\nRequired sections: ${JSON.stringify(s.sections)}\nAcceptance checks: ${JSON.stringify(s.criteria)}`,
      )
      .join("\n")
  );
}
export function validateSkillOutput(raw: unknown, skills: StudioSkill[]) {
  const output = skilledOutputSchema.parse(raw);
  if (
    output.skill_results.length !== skills.length ||
    new Set(output.skill_results.map((s) => s.slug)).size !== skills.length
  )
    throw new Error("Every assigned skill requires exactly one result.");
  for (const skill of skills) {
    const result = output.skill_results.find(
      (r) => r.slug === skill.slug && r.version === skill.version,
    );
    if (
      !result ||
      result.sections.length !== skill.sections.length ||
      skill.sections.some((h) => result.sections.filter((s) => s.heading === h).length !== 1) ||
      result.checks.length !== skill.criteria.length ||
      skill.criteria.some((c) => result.checks.filter((x) => x.criterion === c).length !== 1)
    )
      throw new Error(`Skill format or version mismatch: ${skill.name}.`);
    for (const check of result.checks)
      if (check.status === "blocked" && !output.blockers.includes(check.evidence))
        output.blockers.push(check.evidence);
  }
  return output;
}
export function skillManifest(skills: StudioSkill[]) {
  return skills.map(({ slug, name, version, original_sha256 }) => ({
    slug,
    name,
    version,
    original_sha256,
  }));
}
export function skillDeliverable(
  skills: StudioSkill[],
  output: z.infer<typeof skilledOutputSchema>,
) {
  return (
    output.deliverable +
    "\n\n## Applied skill versions\n" +
    skills.map((s) => `${s.name} (${s.slug}) v${s.version}`).join("\n") +
    output.skill_results
      .map(
        (r) =>
          `\n\n## ${skills.find((s) => s.slug === r.slug)?.name} v${r.version}\n` +
          r.sections.map((s) => `### ${s.heading}\n${s.content}`).join("\n\n") +
          "\n\n" +
          r.checks.map((c) => `${c.status}: ${c.criterion} — ${c.evidence}`).join("\n"),
      )
      .join("")
  );
}
