import { createFileRoute } from "@tanstack/react-router";
import { AdminWorkbench } from "@/components/social/admin-workspace";
export const Route = createFileRoute("/admin/features")({
  head: () => ({
    meta: [
      { title: "Feature Controls — Yaarzo Admin" },
      {
        name: "description",
        content:
          "Internal Yaarzo feature controls administration and account-authorized operations.",
      },
      { property: "og:title", content: "Feature Controls — Yaarzo Admin" },
      {
        property: "og:description",
        content:
          "Internal Yaarzo feature controls administration and account-authorized operations.",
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
  return <AdminWorkbench section="features" title="Feature Controls" />;
}
