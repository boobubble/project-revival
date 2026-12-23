import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { loadContentDetail, seoRpc } from "@/lib/seo/seo.server";
import { seoPublishCheckSchema } from "@/lib/seo/seo.schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "request_publishing",
  title: "Request final publishing authorization",
  description:
    "Check exact-revision CMS eligibility and record a request for the administrator; never approves or publishes, final publishing stays in the CMS.",
  inputSchema: {
    campaign_id: z.string().uuid(),
    content_id: z.string().uuid(),
    revision_id: z.string().uuid(),
    checksum: z.string().min(1).max(128),
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  handler: async (data, ctx) => {
    const client = await supabaseForUser(ctx);
    const { data: linked, error } = await client
      .from("seo_studio_tasks")
      .select("id")
      .eq("campaign_id", data.campaign_id)
      .eq("cms_content_id", data.content_id)
      .limit(1);
    if (error || !linked?.length) throw new Error("CMS content is not linked to this campaign.");
    await loadContentDetail(client, data.content_id);
    await seoRpc(
      client,
      "seo_publish_check",
      { _content_id: data.content_id, _revision_id: data.revision_id, _checksum: data.checksum },
      seoPublishCheckSchema,
    );
    await studioCommand(client, "record", {
      campaign_id: data.campaign_id,
      kind: "knowledge",
      registry_key: `publishing-request:${data.content_id}:${data.revision_id}`,
      body: {
        ...data,
        status: "Ready to Publish",
        requestedAt: new Date().toISOString(),
        published: false,
      },
      reason:
        "Exact-revision eligibility checked; final administrator publishing action required in existing CMS",
    });
    return result({
      status: "Ready to Publish",
      published: false,
      approvalRequired: true,
      contentId: data.content_id,
      revisionId: data.revision_id,
    });
  },
});
