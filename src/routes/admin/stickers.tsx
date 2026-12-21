import { createFileRoute } from "@tanstack/react-router";
import { AdminWorkbench } from "@/components/social/admin-workspace";
export const Route = createFileRoute("/admin/stickers")({
  head: () => ({
    meta: [
      { title: "Stickers & Emoji — Yaarzo Admin" },
      {
        name: "description",
        content:
          "Internal Yaarzo stickers & emoji administration and account-authorized operations.",
      },
      { property: "og:title", content: "Stickers & Emoji — Yaarzo Admin" },
      {
        property: "og:description",
        content:
          "Internal Yaarzo stickers & emoji administration and account-authorized operations.",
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
  return <AdminWorkbench section="stickers" title="Stickers & Emoji" />;
}
