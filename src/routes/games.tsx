import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { YaarzoChat } from "@/components/chat/yaarzo-screen";
import { SEO_CANONICAL_ORIGIN, SEO_OG_IMAGE_URL } from "@/lib/seo/seo.constants";

export const Route = createFileRoute("/games")({
  validateSearch: z.object({
    room: z.string().optional(),
    invite: z.string().optional(),
    game: z.string().optional(),
    tab: z.string().optional(),
    page: z.number().optional(),
  }),
  head: () => ({
    links: [{ rel: "canonical", href: `${SEO_CANONICAL_ORIGIN}/games` }],
    meta: [
      { title: "Multiplayer Games — Yaarzo" },
      {
        name: "description",
        content: "Play Ludo, UNO, Monopoly and Snakes & Ladders with your Yaarzo friends.",
      },
      { property: "og:title", content: "Multiplayer Games — Yaarzo" },
      {
        property: "og:description",
        content: "Four games, your Yaarzo identity, and verified multiplayer results.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SEO_CANONICAL_ORIGIN}/games` },
      { property: "og:image", content: SEO_OG_IMAGE_URL },
      { property: "og:site_name", content: "Yaarzo" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: SEO_OG_IMAGE_URL },
      // App shell, not content: keep crawl budget on the homepage + blog.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: () => <YaarzoChat initialSection="Games" />,
});
