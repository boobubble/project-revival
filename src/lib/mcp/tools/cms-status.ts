import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { loadContentDetail } from "@/lib/seo/seo.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "get_cms_draft_status",
  title: "Retrieve CMS preview and publishing history",
  description:
    "Read the existing draft, preview document, current revision, approvals, publication history and recorded public URL without publishing.",
  inputSchema: { content_id: z.string().uuid() },
  annotations: { readOnlyHint: true, idempotentHint: true },
  handler: async ({ content_id }, ctx) =>
    result(await loadContentDetail(await supabaseForUser(ctx), content_id)),
});
