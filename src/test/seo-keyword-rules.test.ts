import { it, expect } from "vitest";
import { keywordInput, keywordCommand, keywordSchema } from "@/lib/seo/keywords.schemas";
import {
  metricText,
  keywordsCsv,
  parseKeywordDeliverable,
  competitorComparison,
} from "@/lib/seo/keywords";
const record = {
  keyword: "=FORMULA()",
  intent: "informational",
  topic: "chat",
  audience: "adults",
  priority: "P2",
  source: "Manual",
  researched_at: "2026-12-22",
  evidence: [{ url: "https://example.org", retrieved_at: "2026-12-22", note: "Observed" }],
};
it("refuses private evidence destinations and unsourced metrics", () => {
  expect(
    keywordInput.safeParse({
      ...record,
      evidence: [{ url: "http://localhost", retrieved_at: "2026-12-22", note: "bad" }],
    }).success,
  ).toBe(false);
  expect(keywordInput.safeParse({ ...record, metrics: { volume: { value: 200 } } }).success).toBe(
    false,
  );
});
it("distinguishes provider metrics from estimates and unavailable values", () => {
  const k = keywordSchema.parse({
    ...record,
    id: "11111111-1111-4111-8111-111111111111",
    campaign_id: "22222222-2222-4222-8222-222222222222",
    country: "IN",
    language: "en",
    version: 1,
    status: "draft",
    verification: "unverified",
    target_url: "",
    cms_content_id: null,
    cluster_id: null,
    cluster_role: "secondary",
    task_id: null,
    task_version: null,
    run_id: null,
    created_at: "2026-12-22",
    review_reason: "",
    metrics: {
      volume: {
        value: 123,
        classification: "estimate",
        provider: "Manual estimate",
        source_url: "https://example.org",
        date: "2026-12-22",
      },
    },
  });
  expect(metricText(k, "volume")).toContain("Estimate");
  expect(metricText(k, "difficulty")).toBe("Unavailable");
  expect(keywordsCsv([k])).toContain("'=FORMULA()");
});
it("parses complete keyword deliverables and rejects non-keyword prose", () => {
  expect(parseKeywordDeliverable(JSON.stringify([record]))).toHaveLength(1);
  expect(() => parseKeywordDeliverable("fictional metrics")).toThrow();
});
it("requires an explicit Director and current version for review", () => {
  expect(
    keywordCommand.safeParse({
      action: "review",
      data: {
        campaign_id: "22222222-2222-4222-8222-222222222222",
        id: "11111111-1111-4111-8111-111111111111",
        version: 1,
        reason: "review",
        reviewer_agent: 2,
        decision: "approved",
        verification: "verified",
      },
    }).success,
  ).toBe(false);
});
it("identifies gaps only against saved matching-market inventory", () => {
  const base = keywordSchema.parse({
    ...record,
    id: "11111111-1111-4111-8111-111111111111",
    campaign_id: "22222222-2222-4222-8222-222222222222",
    country: "IN",
    language: "en",
    version: 1,
    status: "approved",
    verification: "unverified",
    target_url: "/chatroom",
    cms_content_id: null,
    cluster_id: null,
    cluster_role: "secondary",
    task_id: null,
    task_version: null,
    run_id: null,
    created_at: "2026-12-22",
    review_reason: "",
  });
  const competitor = {
    ...base,
    id: "33333333-3333-4333-8333-333333333333",
    competitor: "example.org",
  };
  expect(competitorComparison([competitor], [base])[0]).toMatchObject({
    shared: true,
    gap: false,
    suggestedUrl: "/chatroom",
  });
  expect(competitorComparison([competitor], [{ ...base, country: "PK" }])[0]).toMatchObject({
    shared: false,
    gap: true,
    suggestedUrl: "Not assigned",
  });
});
