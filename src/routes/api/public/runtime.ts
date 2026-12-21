import { createFileRoute } from "@tanstack/react-router";
import { publicRuntime } from "@/lib/system/configuration.server";
export const Route = createFileRoute("/api/public/runtime")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(await publicRuntime(), { headers: { "Cache-Control": "no-store" } }),
    },
  },
});
