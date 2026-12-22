import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { YaarzoChat } from "@/components/chat/yaarzo-screen";

export const Route = createFileRoute("/seo")({
  validateSearch: z.object({}),
  head: () => ({
    meta: [
      { title: "SEO Studio — Yaarzo" },
      { name: "description", content: "Run the 7-agent SEO pipeline for static pages and blog posts." },
    ],
  }),
  component: () => <YaarzoChat initialSection="SEO Studio" />,
});
