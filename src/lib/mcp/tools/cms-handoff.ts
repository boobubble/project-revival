import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { commandInput } from "@/lib/seo-studio/schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "submit_cms_draft",
  title: "Hand approved content to CMS draft",
  description:
    "Create the existing CMS draft only after exact-version Director verification and audit; repeated handoff reuses the same draft and never publishes.",
  inputSchema: {
    task_id: z.string().uuid(),
    version: z.number().int().min(1),
    title: z.string().trim().min(1).max(200),
    slug: z.string().trim().min(3).max(80),
    content_type: z.enum(["landing_page", "blog_post"]),
    language_code: z.string().min(2).max(12),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  handler: async (data, ctx) => {
    const input = commandInput.parse({ action: "handoff", data });
    return result(await studioCommand(await supabaseForUser(ctx), input.action, input.data));
  },
});
