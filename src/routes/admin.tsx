import { createFileRoute } from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/admin-shell";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Yaarzo — Administration" },
      { name: "description", content: "Manage Yaarzo community settings and moderation." },
      { property: "og:title", content: "Yaarzo — Administration" },
      { property: "og:description", content: "Manage Yaarzo community settings and moderation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "googlebot", content: "noindex, nofollow" },
    ],
  }),
  component: AdminShell,
});
