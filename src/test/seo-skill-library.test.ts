// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import originals from "@/lib/seo-studio/skills/builtin.json";
import {
  assignedSkills,
  skillSchema,
  skillSaveInput,
  skillInstructions,
  validateSkillOutput,
  skillDeliverable,
  SKILL_SAFEGUARDS_VERSION,
  SKILL_SAFEGUARDS,
  SKILL_CORRECTIONS,
  skillAcceptance,
} from "@/lib/seo-studio/skills";
import { createHash } from "node:crypto";
const skills = skillSchema.array().parse(originals);
import { skillOutput } from "./fixtures/seo-skill-output";
describe("Seven-skill integration rules", () => {
  it("places mandatory owner safeguards and corrections above original instructions", () => {
    const prompt = skillInstructions(skills);
    expect(prompt.indexOf(SKILL_SAFEGUARDS)).toBeLessThan(prompt.indexOf(skills[0]!.instructions));
    for (const skill of skills) expect(prompt).toContain(SKILL_CORRECTIONS[skill.slug]);
    expect(prompt).toContain("2–40-character");
    expect(prompt).toContain("1,500–2,000-page SEO plan as unverified");
    expect(prompt).toContain("draft-only");
  });
  it("never certifies model-generated checks as acceptance", () => {
    const assigned = assignedSkills(skills, 2);
    const output = validateSkillOutput(skillOutput(2), assigned);
    expect(skillAcceptance(output)).toMatchObject({
      status: "blocked",
      cms_handoff: "draft-only",
      safeguards_version: SKILL_SAFEGUARDS_VERSION,
    });
    for (const result of output.skill_results)
      for (const check of result.checks) check.status = "supported";
    output.blockers = [];
    expect(skillAcceptance(output)).toMatchObject({
      status: "unverified",
      independent_review_required: true,
    });
  });
  it("rejects substituted unknown skills even in a seven-item library", () => {
    expect(() =>
      assignedSkills(
        skills.map((s, i) => (i === 0 ? { ...s, slug: "yaarzo-unknown" } : s)),
        2,
      ),
    ).toThrow("Unknown skill");
  });
  it("rejects blank evidence even when a generated check claims support", () => {
    const output = skillOutput(2);
    const first = output.skill_results[0]?.checks[0];
    if (!first) throw new Error("Fixture requires a check");
    first.status = "supported";
    first.evidence = "   ";
    expect(() => validateSkillOutput(output, assignedSkills(skills, 2))).toThrow();
  });
  it("preserves every original byte and checksum", () => {
    expect(skills).toHaveLength(7);
    for (const s of skills) {
      const original = readFileSync(`docs/seo-department/skills/${s.slug}.md`, "utf8");
      expect(s.instructions).toBe(original);
      expect(createHash("sha256").update(original).digest("hex")).toBe(s.original_sha256);
    }
  });
  it.each([1, 2, 3, 4, 5, 6, 7])("injects active assigned instructions for agent %i", (agent) => {
    const assigned = assignedSkills(skills, agent);
    expect(assigned.length).toBeGreaterThan(0);
    const prompt = skillInstructions(assigned);
    for (const s of assigned) expect(prompt).toContain(s.instructions);
    if (agent === 1) expect(assigned).toHaveLength(7);
  });
  it("rejects missing library and disabled assignments", () => {
    expect(() => assignedSkills(skills.slice(1), 2)).toThrow("complete");
    expect(() =>
      assignedSkills(
        skills.map((s) => ({ ...s, enabled: false })),
        2,
      ),
    ).toThrow("disabled");
  });
  it("does not block an agent on a disabled unassigned skill", () => {
    expect(
      assignedSkills(
        skills.map((s) => ({ ...s, enabled: s.slug !== "yaarzo-code-review" })),
        2,
      ),
    ).toEqual(skills.filter((s) => s.agents.includes(2)));
  });
  it("protects Director and rejects duplicate mappings", () => {
    expect(skillSaveInput.safeParse({ ...skills[0], agents: [2], reason: "Reason" }).success).toBe(
      false,
    );
    expect(
      skillSaveInput.safeParse({ ...skills[0], agents: [1, 1], reason: "Reason" }).success,
    ).toBe(false);
  });
  it.each([1, 2, 3, 4, 5, 6, 7])(
    "validates skill-specific sections and checks for agent %i",
    (agent) => {
      const assigned = assignedSkills(skills, agent),
        output = validateSkillOutput(skillOutput(agent), assigned);
      expect(output.blockers).toContain("Independent acceptance not yet available.");
      for (const s of assigned)
        expect(skillDeliverable(assigned, output)).toContain(`${s.name} (${s.slug}) v1`);
    },
  );
  it("rejects stale versions, missing sections and missing checks", () => {
    for (const change of ["version", "sections", "checks"]) {
      const output = skillOutput(2);
      const first = output.skill_results[0];
      if (!first) throw new Error();
      if (change === "version") first.version = 99;
      else if (change === "sections") first.sections = [];
      else first.checks = [];
      expect(() => validateSkillOutput(output, assignedSkills(skills, 2))).toThrow("mismatch");
    }
  });
});
