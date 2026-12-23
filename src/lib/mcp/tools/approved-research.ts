import { defineTool } from "@lovable.dev/mcp-js";
import { snapshotInput } from "@/lib/seo-studio/schemas";
import { studioSnapshot } from "@/lib/seo-studio/studio.server";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "get_approved_research",
  title: "Retrieve approved research",
  description:
    "Retrieve keyword and competitor deliverables with an exact-version Director approval; never treat unreviewed registers as approved.",
  inputSchema: snapshotInput.shape,
  annotations: { readOnlyHint: true, idempotentHint: true },
  handler: async ({ campaign, page }, ctx) => {
    const snapshot = await studioSnapshot(await supabaseForUser(ctx), campaign, page);
    return result({
      tasks: snapshot.tasks.filter(
        (t) =>
          [2, 3].includes(t.agent) &&
          ["Approved", "Completed"].includes(t.status) &&
          snapshot.decisions.some(
            (d) =>
              d.task_id === t.id &&
              d.task_version === t.version &&
              d.reviewer_agent === 1 &&
              d.decision === "Approved",
          ),
      ),
      note: "Page-bounded approval evidence; omitted items are not established as approved by this page.",
    });
  },
});
