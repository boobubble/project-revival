import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { commandInput } from "@/lib/seo-studio/schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "submit_content_revision",
  title: "Submit generated content for review",
  description:
    "Save a specialist deliverable against its current version; creates a new version and requires fresh review, never approval or publication.",
  inputSchema: {
    task_id: z.string().uuid(),
    version: z.number().int().min(1),
    deliverable: z.string().trim().min(1).max(60000),
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  handler: async (data, ctx) => {
    const input = commandInput.parse({ action: "deliverable", data });
    return result(await studioCommand(await supabaseForUser(ctx), input.action, input.data));
  },
});
