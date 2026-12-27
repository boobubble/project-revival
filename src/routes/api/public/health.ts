import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/health")({ server: { handlers: {
  GET: async () => Response.json({ service: "yaarzo-application", status: "ok", checkedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } }),
} } });