import { defineTool } from "@lovable.dev/mcp-js";
import { snapshotInput } from "@/lib/seo-studio/schemas";
import { studioSnapshot } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "get_site_plans",
  title: "Retrieve Site Plans and assignments",
  description:
    "Read a bounded page of private campaigns, assignments, evidence, audit findings and decision history as an administrator.",
  inputSchema: snapshotInput.shape,
  annotations: { readOnlyHint: true, idempotentHint: true },
  handler: async ({ campaign, page }, ctx) =>
    result(await studioSnapshot(await supabaseForUser(ctx), campaign, page)),
});
