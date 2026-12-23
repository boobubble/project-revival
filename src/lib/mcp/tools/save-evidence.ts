import { defineTool } from "@lovable.dev/mcp-js";
import { commandInput } from "@/lib/seo-studio/schemas";
import { studioCommand } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
const record = commandInput.options.find((s) => s.shape.action.value === "record")!;
export default defineTool({
  name: "save_research_evidence", title: "Save research evidence",
  description: "Append a versioned research register with source URLs, research date, confidence and evidence classification; does not approve a task.",
  inputSchema: { data: record.shape.data }, annotations: { readOnlyHint: false, destructiveHint: false },
  handler: async ({ data }, ctx) => {
    const input = commandInput.parse({ action: "record", data });
    return result(await studioCommand(await supabaseForUser(ctx), input.action, input.data));
  },
});
