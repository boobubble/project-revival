import { createFileRoute } from "@tanstack/react-router";
import { AdminWorkbench } from "@/components/social/admin-workspace";
export const Route = createFileRoute("/admin/staff")({
  head: () => ({
    meta: [
      { title: "Staff & Roles — Yaarzo Admin" },
      {
        name: "description",
        content: "Internal Yaarzo staff & roles administration and account-authorized operations.",
      },
      { property: "og:title", content: "Staff & Roles — Yaarzo Admin" },
      {
        property: "og:description",
        content: "Internal Yaarzo staff & roles administration and account-authorized operations.",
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
  return <AdminWorkbench section="staff" title="Staff & Roles" />;
}
