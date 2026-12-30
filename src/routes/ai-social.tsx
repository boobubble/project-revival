import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { AiSocialWorkspace } from "@/components/ai-social/workspace";
export const Route = createFileRoute("/ai-social")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "AI Friends & Creativity — Yaarzo" },
      {
        name: "description",
        content: "Your consent-controlled Yaarzo AI friends, poetry and reviewed creative drafts.",
      },
      { property: "og:title", content: "AI Friends & Creativity — Yaarzo" },
      {
        property: "og:description",
        content: "Clearly identified AI, private member controls and reviewed drafts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AiSocialWorkspace,
});
