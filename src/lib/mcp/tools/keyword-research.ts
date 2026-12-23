import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { importKeywords, keywordCommand } from "@/lib/seo/keywords.schemas";
import { commandKeywords, loadKeywords } from "@/lib/seo/keywords.server";
import { supabaseForUser, result } from "../supabase";
export const remoteKeywordInput = importKeywords.extend({
  task_id: z.string().uuid(),
  task_version: z.number().int().positive(),
});
export const submitKeywordResearch = defineTool({
  name: "submit_keyword_research",
  title: "Save sourced keyword research",
  description:
    "Agent 02 or 03 submits sourced keyword records against its exact campaign task version. Metrics require provider/date/source and classification. Records remain drafts, not approved. Agent 01 must review separately. Never creates or publishes CMS content.",
  inputSchema: remoteKeywordInput.shape,
  annotations: { readOnlyHint: false, destructiveHint: false },
  handler: async (data, ctx) =>
    result(
      await commandKeywords(
        await supabaseForUser(ctx),
        keywordCommand.parse({ action: "import", data: remoteKeywordInput.parse(data) }),
      ),
    ),
});
export default defineTool({
  name: "get_keyword_bank",
  title: "Read approved keyword bank",
  description:
    "Retrieve up to 50 approved keywords, assignments, evidence and shared clusters in a campaign. Agent 04 maps architecture; Agent 05 and 07 consume approved assignments. Missing metrics are unavailable.",
  inputSchema: { campaign_id: z.string().uuid(), page: z.number().int().min(0).max(10000) },
  annotations: { readOnlyHint: true, idempotentHint: true },
  handler: async ({ campaign_id, page }, ctx) =>
    result(
      await loadKeywords(await supabaseForUser(ctx), {
        campaign: campaign_id,
        page,
        status: "approved",
        search: "",
        intent: "",
        priority: "",
        country: "",
        sort: "newest",
        section: "keyword-bank",
      }),
    ),
});
