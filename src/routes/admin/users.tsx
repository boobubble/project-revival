import { createFileRoute } from "@tanstack/react-router";
import { AdminWorkbench } from "@/components/social/admin-workspace";
export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      { title: "User Management — Yaarzo Admin" },
      {
        name: "description",
        content: "Internal Yaarzo users administration and account-authorized operations.",
      },
      { property: "og:title", content: "User Management — Yaarzo Admin" },
      {
        property: "og:description",
        content: "Internal Yaarzo users administration and account-authorized operations.",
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
  return <AdminWorkbench section="users" title="Users" />;
}
