import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { YaarzoChat } from "@/components/chat/yaarzo-screen";
import { sections, sectionLabels, type SocialSection } from "@/lib/social/contracts";
export const Route = createFileRoute("/social/$section")({
  validateSearch: (value: unknown) =>
    z
      .object({
        entry: z.string().uuid().optional(),
        tab: z.string().optional(),
        compose: z.string().optional(),
      })
      .parse(value),
  beforeLoad: ({ params }) => {
    if (!sections.some((s) => s === params.section)) throw notFound();
  },
  head: ({ params }) => {
    const title = sectionLabels[params.section as SocialSection] ?? "Community";
    const description = `Yaarzo ${title.toLowerCase()}: your community, activity and connections.`;
    return {
      meta: [
        { title: `${title} — Yaarzo` },
        { name: "description", content: description },
        { property: "og:title", content: `${title} — Yaarzo` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        // These are session-driven application screens, not public entity pages.
        { name: "robots", content: "noindex, follow" },
        { name: "googlebot", content: "noindex, follow" },
      ],
    };
  },
  component: SocialRoute,
});
function SocialRoute() {
  const { section } = Route.useParams();
  const { entry } = Route.useSearch();
  return <YaarzoChat initialSection={sectionLabels[section as SocialSection]} entryId={entry} />;
}
