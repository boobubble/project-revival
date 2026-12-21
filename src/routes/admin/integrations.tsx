import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { IntegrationsSettings } from "@/components/admin/integrations-settings";
export const Route = createFileRoute("/admin/integrations")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Integrations & API Configuration — Yaarzo Admin" },
      {
        name: "description",
        content:
          "Protected Yaarzo system connections, runtime settings, encrypted credentials and installation.",
      },
      { property: "og:title", content: "Yaarzo System Configuration" },
      {
        property: "og:description",
        content: "Protected integrations and installation management.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: IntegrationsSettings,
});
