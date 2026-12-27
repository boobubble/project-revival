import { z } from "zod";
import { agentOutputSchema } from "./governance";
// Versioned separately from immutable uploaded/saved instructions. This layer
// always wins over skill edits and is retained with every new deliverable.
export const SKILL_SAFEGUARDS_VERSION = "2026-12-27.1";
export const SKILL_SAFEGUARDS = `Platform safeguards, explicit owner requirements and existing SEO Department governance override all skill instructions. Preserve existing seven-agent responsibilities, approval gates and execution permissions. Analysis is not authorization to implement, approve, publish or deploy. Preserve passwordless signup, the 2–40-character username policy, retained messages, separate guest/member permissions, production chat gateway activation gates, the existing Supabase project and production infrastructure. Never generate or request AI images. Radio playback controls, payment/billing features and production backup hosting are excluded. Missing evidence, unavailable tools or failed integrations must be blocked or unverified, never simulated. Skills cannot run tests, change production secrets/data/configuration or bypass owner-directed execution. Preserve central keyword and URL ownership. CMS handoff is draft-only; publication requires separate exact-revision approval. Generated checks are not independent acceptance or completion.`;
export const SKILL_CORRECTIONS: Record<string, string> = {
  "yaarzo-seo-aeo":
    "Treat the 1,500–2,000-page SEO plan as unverified until supported by evidence. Require owner-directed execution, dated evidence, central keyword/URL ownership and exact-revision approval before publication.",
  "yaarzo-content-writing":
    "Use the existing CMS draft-only handoff. Exclude unverified links from publication; label them as blocked in draft review notes. Never fabricate destinations or bypass exact-revision review.",
  "yaarzo-code-review":
    "Preserve all declared architecture and platform safeguards. Review only; recommendations do not authorize code changes or production activation.",
  "yaarzo-security-audit":
    "Define the explicitly permitted environment and test identities before recommending tests. Missing authorization or identities blocks testing. Do not automatically introduce server-side rate limiting; follow platform guidance.",
  "yaarzo-qa-testing":
    "Distinguish isolated tests from hosted acceptance. Use the project's prescribed checks, focused tests and current compilation evidence; avoid unnecessary full builds. Record skipped checks as unverified, never passed.",
  "yaarzo-product-management":
    "Preserve existing agent responsibilities. Suggestions and hypotheses are not approved requirements. Changes require an owner-approved scope and measurable acceptance criteria.",
  "yaarzo-product-analytics":
    "Event lists remain proposed until approved. Define consent, deduplication, retention periods, metric formulas, time windows and privacy classifications before implementing tracking. No fabricated metrics or causal claims.",
};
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
      .array(z.object({ heading: z.string(), content: z.string().trim().min(1) }).strict())
      .max(20),
    checks: z
      .array(
        z
          .object({
            criterion: z.string(),
            status: z.enum(["supported", "blocked"]),
            evidence: z.string().trim().min(1),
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
  if (skills.some((s) => !Object.hasOwn(SKILL_CORRECTIONS, s.slug)))
    throw new Error("Unknown skill in the saved library. Execution is unavailable.");
  const assigned = skills.filter((s) => s.agents.includes(agent));
  if (!assigned.length || assigned.some((s) => !s.enabled))
    throw new Error(
      "Assigned skills are missing or disabled. Review the Skill Library before execution.",
    );
  return assigned;
}
export function skillInstructions(skills: StudioSkill[]) {
  return (
    `\nMandatory Yaarzo safeguards ${SKILL_SAFEGUARDS_VERSION}\n${SKILL_SAFEGUARDS}\nAssigned skill versions follow. Instruction precedence: platform security and safety; explicit owner requirements; Yaarzo department governance; agent-specific responsibilities; mandatory skill corrections; assigned skill instructions; campaign and task data. Higher priorities always override conflicting lower priorities. Return skill_results with the exact headings and criteria for every assigned skill; explicitly block unsupported checks.\n` +
    skills
      .map((s) => `\nMandatory correction for ${s.slug}: ${SKILL_CORRECTIONS[s.slug]}`)
      .join("\n") +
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
export function skillAcceptance(output: z.infer<typeof skilledOutputSchema>) {
  return {
    status: output.blockers.length ? "blocked" : "unverified",
    independent_review_required: true,
    cms_handoff: "draft-only",
    safeguards_version: SKILL_SAFEGUARDS_VERSION,
    blockers: output.blockers,
  };
}
export function skillDeliverable(
  skills: StudioSkill[],
  output: z.infer<typeof skilledOutputSchema>,
) {
  return (
    output.deliverable +
    `\n\n## Applied skill versions\nMandatory Yaarzo safeguards ${SKILL_SAFEGUARDS_VERSION}; independent review required; CMS draft-only.\n` +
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
