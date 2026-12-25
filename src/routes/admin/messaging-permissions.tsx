import { createFileRoute } from "@tanstack/react-router";
import { MessagingPermissions } from "@/components/social/messaging-permissions";
import { messagingSearchSchema } from "@/lib/social/admin-messaging";

export const Route = createFileRoute("/admin/messaging-permissions")({
  validateSearch: messagingSearchSchema,
  head: () => ({
    meta: [
      { title: "Messaging Permissions — Yaarzo Admin" },
      {
        name: "description",
        content:
          "Manage independent lobby and direct messaging permissions for members and guests.",
      },
      { property: "og:title", content: "Messaging Permissions — Yaarzo Admin" },
      {
        property: "og:description",
        content: "Administrator-only messaging controls and audit history.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: MessagingPermissions,
});
