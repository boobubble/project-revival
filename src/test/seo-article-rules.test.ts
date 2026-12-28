import { describe, expect, it } from "vitest";
import {
  articleInput,
  taskCanRun,
  encodeArticleDraft,
  decodeArticleDraft,
  recipeFromObjective,
  recipeFromRecord,
  ARTICLE_OBJECTIVE_PREFIX,
  runModelLabel,
} from "@/lib/seo-studio/article";
const recipe = {
  topic: "Useful chat safety",
  contentType: "SEO Blog Article",
  provider: "openai",
  model: "approved-test-model",
};
describe("Article generator rules", () => {
  it("requires topic and compatible selection fields, with India/English defaults", () => {
    expect(articleInput.parse(recipe)).toMatchObject({
      country: "IN",
      language: "English",
      targetUrl: "",
    });
    expect(articleInput.safeParse({ ...recipe, topic: " " }).success).toBe(false);
    expect(articleInput.safeParse({ ...recipe, provider: "other" }).success).toBe(false);
    expect(articleInput.safeParse({ ...recipe, model: "" }).success).toBe(false);
  });
  it("never runs before every dependency completes", () => {
    const task = { id: "writer", status: "Assigned", dependencies: ["brief"] };
    expect(taskCanRun(task, [{ id: "brief", status: "Review" }], [])).toBe(false);
    expect(taskCanRun(task, [{ id: "brief", status: "Completed" }], [])).toBe(true);
    expect(taskCanRun(task, [], [])).toBe(false);
  });
  it.each(["Review", "Submitted for Review", "Under Review", "Approved", "Verified"])(
    "keeps dependent agents paused while their prerequisite is %s",
    (status) => {
      const task = { id: "writer", status: "Assigned", dependencies: ["brief"] };
      expect(taskCanRun(task, [{ id: "brief", status }], [])).toBe(false);
      expect(taskCanRun(task, [{ id: "brief", status: "Completed" }], [])).toBe(true);
      expect(taskCanRun({ ...task, status }, [{ id: "brief", status: "Completed" }], [])).toBe(
        false,
      );
    },
  );
  it.each(["running", "unknown"])("does not replay %s runs", (status) => {
    expect(
      taskCanRun(
        { id: "writer", status: "Assigned", dependencies: [] },
        [],
        [{ task_id: "writer", status }],
      ),
    ).toBe(false);
  });
  it("does not re-execute completed or reviewed outputs", () => {
    for (const status of ["Completed", "Review", "Approved", "Cancelled"])
      expect(taskCanRun({ id: "writer", status, dependencies: [] }, [], [])).toBe(false);
  });
  it("round-trips article/SEO edits without losing the body", () => {
    const draft = {
      headline: "Headline",
      seoTitle: "Search title",
      metaDescription: "Description",
      body: "# Article\n\n## Details\nOriginal copy",
    };
    expect(decodeArticleDraft(encodeArticleDraft(draft))).toEqual(draft);
    expect(decodeArticleDraft("Legacy copy").body).toBe("Legacy copy");
  });
  it("freezes provider/model in the existing campaign objective", () => {
    expect(
      recipeFromObjective(`${ARTICLE_OBJECTIVE_PREFIX}${JSON.stringify(recipe)}\nRequirements`),
    ).toMatchObject(recipe);
    expect(recipeFromObjective("Existing unrelated campaign")).toBeNull();
    expect(() => recipeFromObjective(`${ARTICLE_OBJECTIVE_PREFIX}invalid`)).toThrow();
    expect(recipeFromRecord("invalid")).toBeNull();
  });
  it("displays actual saved provider/model, not the legacy model label", () => {
    expect(
      runModelLabel(
        JSON.stringify({ research: { provider: "anthropic", model: "approved-claude" } }),
        "legacy",
      ),
    ).toBe("anthropic / approved-claude");
    expect(runModelLabel("invalid", "legacy")).toBe("legacy");
  });
});
