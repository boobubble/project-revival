import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/ai-social-schedules")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { schedulerAuthorized } = await import("@/lib/ai-social/scheduler-auth.server");
        if (
          !(await schedulerAuthorized(
            request.headers.get("authorization"),
            process.env["LOVABLE_CRON_SECRET"],
          ))
        )
          return new Response("Unauthorized", { status: 401 });
        try {
          const { scheduledTick } = await import("@/lib/ai-social/social.server");
          return Response.json(await scheduledTick(), { headers: { "Cache-Control": "no-store" } });
        } catch {
          return Response.json(
            {
              error:
                "Scheduled draft processing could not be confirmed. Check private administrator usage before retrying.",
            },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
