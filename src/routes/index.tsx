import { createFileRoute } from "@tanstack/react-router";
import { YaarzoLanding } from "@/components/landing/yaarzo-landing";
import { PublicEntry } from "@/components/chat/public-entry";
import { SEO_CANONICAL_ORIGIN, SEO_OG_IMAGE_URL } from "@/lib/seo/seo.constants";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "canonical", href: `${SEO_CANONICAL_ORIGIN}/` }],
    meta: [
      { title: "Yaarzo — Free Online Chatrooms & Make Friends Online" },
      {
        name: "description",
        content:
          "Make friends online with Yaarzo: free online chatrooms, group conversations, interest-based communities, poetry and shayari. An Indian chat app for real connections.",
      },
      { property: "og:title", content: "Yaarzo — Free Online Chatrooms & Make Friends Online" },
      {
        property: "og:description",
        content:
          "Find your people with free chatrooms, communities, poetry and meaningful conversations on Yaarzo.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SEO_CANONICAL_ORIGIN}/` },
      { property: "og:image", content: SEO_OG_IMAGE_URL },
      { property: "og:site_name", content: "Yaarzo" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Yaarzo — Free Online Chatrooms & Make Friends Online" },
      {
        name: "twitter:description",
        content:
          "Find your people with free chatrooms, communities, poetry and meaningful conversations on Yaarzo.",
      },
      { name: "twitter:image", content: SEO_OG_IMAGE_URL },
    ],
    // Organization + WebSite JSON-LD lives on the root head, so every public
    // page carries it without duplication.
  }),
  component: HomePage,
});

function HomePage() {
  // Open while verifying so SSR delivers the landing copy to crawlers; a
  // confirmed session still lands on the chatroom.
  return (
    <PublicEntry openWhileVerifying>
      <YaarzoLanding />
    </PublicEntry>
  );
}
