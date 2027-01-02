import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/ai-chatroom-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { schedulerAuthorized } = await import("@/lib/ai-social/scheduler-auth.server");
        if (
          !(await schedulerAuthorized(
            request.headers.get("Authorization"),
            process.env["LOVABLE_CRON_SECRET"],
          ))
        )
          return new Response("Unauthorized", { status: 401 });
        // Caller cannot select identities, rooms, model, payloads or concurrency.
        if (request.headers.get("content-length") && request.headers.get("content-length") !== "0")
          return new Response("No request body allowed", { status: 400 });
        try {
          const { processRoomBatch } = await import("@/lib/ai-chatroom/room.server");
          return Response.json(await processRoomBatch(), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return Response.json({ error: "AI room worker unavailable" }, { status: 503 });
        }
      },
    },
  },
});
