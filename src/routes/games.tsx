import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { YaarzoChat } from "@/components/chat/yaarzo-screen";
export const Route = createFileRoute("/games")({
  validateSearch: z.object({
    room: z.string().optional(),
    invite: z.string().optional(),
    game: z.string().optional(),
    tab: z.string().optional(),
    page: z.number().optional(),
  }),
  head: () => ({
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
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <YaarzoChat initialSection="Games" />,
});
