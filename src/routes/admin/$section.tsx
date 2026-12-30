import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";

import { AdminWorkbench } from "@/components/social/admin-workspace";

export const Route = createFileRoute("/admin/$section")({
  validateSearch: z.object({
    keywordSearch: z.string().optional(),
    keywordStatus: z.string().optional(),
    keywordIntent: z.string().optional(),
    keywordPriority: z.string().optional(),
    keywordCountry: z.string().optional(),
    keywordSort: z.string().optional(),
    keywordPage: z.number().optional(),
    studioTab: z.string().optional(),
    aiTab: z.string().optional(),
    campaign: z.string().optional(),
    studioPage: z.number().optional(),
  }),
  head: ({ params }) => {
    const title = titleFor(params.section);
    return {
      meta: [
        { title: `${title} — Yaarzo Admin` },
        {
          name: "description",
          content: `Internal Yaarzo ${title.toLowerCase()} administration area.`,
        },
        { property: "og:title", content: `${title} — Yaarzo Admin` },
        {
          property: "og:description",
          content: `Internal Yaarzo ${title.toLowerCase()} administration area.`,
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "robots", content: "noindex, nofollow" },
        { name: "googlebot", content: "noindex, nofollow" },
      ],
    };
  },
  component: AdminSectionShell,
});

function titleFor(slug: string) {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function AdminSectionShell() {
  const { section } = Route.useParams();
  const title = titleFor(section);

  return <AdminWorkbench section={section} title={title} />;
}
