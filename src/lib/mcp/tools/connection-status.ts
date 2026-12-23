import { defineTool } from "@lovable.dev/mcp-js";
import { supabaseForUser, result } from "../supabase";
export default defineTool({
  name: "connection_status",
  title: "Verify Yaarzo connection",
  description:
    "Verify the current OAuth caller and administrator access without starting research or publishing.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true },
  handler: async (_args, ctx) => {
    await supabaseForUser(ctx);
    return result({
      status: "Connected",
      configured: true,
      authenticated: true,
      operational: true,
      scope: "This authenticated MCP request only",
      automaticPublishing: false,
    });
  },
});
