import { describe, it, expect } from "vitest";
import {
  AGENTS,
  STATUS,
  agentInstructions,
  agentOutputSchema,
  operatingDocument,
} from "@/lib/seo-studio/governance";
import { commandInput } from "@/lib/seo-studio/schemas";
import { csv } from "@/lib/seo-studio/export";
describe("SEO Department shared contracts", () => {
  it("defines all seven specialists in runtime and documents", () => {
    expect(AGENTS.map((a) => a.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const a of AGENTS) expect(operatingDocument()).toContain(agentInstructions(a.id));
  });
  it("preserves the required task status vocabulary", () =>
    expect(STATUS).toEqual([
      "Not Started",
      "Assigned",
      "In Progress",
      "Review",
      "Submitted for Review",
      "Under Review",
      "Approved",
      "Verified",
      "Revision Required",
      "Cancelled",
      "Completed",
      "Blocked",
      "Rejected",
      "Needs Revision",
      "Deferred",
    ]));
  it("requires a complete agent deliverable", () =>
    expect(
      agentOutputSchema.safeParse({
        deliverable: "",
        evidence: [],
        recommendations: [],
        blockers: [],
      }).success,
    ).toBe(false));
  it("requires a reason and owner instruction", () =>
    expect(
      commandInput.safeParse({
        action: "settings",
        data: { execution_enabled: true, owner_instruction: "" },
      }).success,
    ).toBe(false));
  it("escapes CSV formulas and quoted text", () =>
    expect(csv([{ key: "=SUM(1)", text: 'a"b' }])).toBe('"key","text"\r\n"\'=SUM(1)","a""b"'));
});
