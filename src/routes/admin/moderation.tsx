import { createFileRoute } from "@tanstack/react-router";
import { AdminWorkbench } from "@/components/social/admin-workspace";
export const Route = createFileRoute("/admin/moderation")({
  head: () => ({
    meta: [
      { title: "Moderation Center — Yaarzo Admin" },
      {
        name: "description",
        content: "Internal Yaarzo moderation administration and account-authorized operations.",
      },
      { property: "og:title", content: "Moderation Center — Yaarzo Admin" },
      {
        property: "og:description",
        content: "Internal Yaarzo moderation administration and account-authorized operations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "googlebot", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});
function AdminPage() {
  return <AdminWorkbench section="moderation" title="Moderation" />;
}
