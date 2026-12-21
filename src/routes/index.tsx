import { createFileRoute } from "@tanstack/react-router";
import { YaarzoLanding } from "@/components/landing/yaarzo-landing";
import { PublicEntry } from "@/components/chat/public-entry";

export const Route = createFileRoute("/")({
  head: () => ({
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
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Yaarzo — Free Online Chatrooms & Make Friends Online" },
      {
        name: "twitter:description",
        content:
          "Find your people with free chatrooms, communities, poetry and meaningful conversations on Yaarzo.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <PublicEntry>
      <YaarzoLanding />
    </PublicEntry>
  );
}
