import { createFileRoute, redirect } from "@tanstack/react-router";

import { YaarzoChat } from "@/components/chat/yaarzo-screen";
import { sections, type SocialSection } from "@/lib/social/contracts";
import { SEO_CANONICAL_ORIGIN, SEO_OG_IMAGE_URL } from "@/lib/seo/seo.constants";

export const Route = createFileRoute("/chatroom")({
  validateSearch: (
    value: Record<string, unknown>,
  ): { account?: "signin" | "signup"; view?: string; recipient?: string; returnSection?: SocialSection } => ({
    ...(value["account"] === "signin" || value["account"] === "signup"
      ? { account: value["account"] }
      : {}),
    ...(typeof value["view"] === "string" ? { view: value["view"] } : {}),
    ...(sections.some(section => section === value["returnSection"]) ? { returnSection: value["returnSection"] as SocialSection } : {}),
    ...(typeof value["recipient"] === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value["recipient"]) ? { recipient: value["recipient"] } : {}),
  }),
  beforeLoad: ({ search }) => {
    if (search.account === "signin")
      throw redirect({ to: "/account", search: { mode: "signin" }, replace: true });
  },
  head: () => ({
    links: [{ rel: "canonical", href: `${SEO_CANONICAL_ORIGIN}/chatroom` }],
    meta: [
      { title: "Yaarzo Chatroom — Community Space" },
      { name: "description", content: "Explore the Yaarzo community chatroom and social spaces." },
      { property: "og:title", content: "Yaarzo Chatroom — Community Space" },
      {
        property: "og:description",
        content: "Explore the Yaarzo community chatroom and social spaces.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SEO_CANONICAL_ORIGIN}/chatroom` },
      { property: "og:image", content: SEO_OG_IMAGE_URL },
      { property: "og:site_name", content: "Yaarzo" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: SEO_OG_IMAGE_URL },
      // App shell, not content: keep crawl budget on the homepage + blog.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: ChatroomPage,
});

function ChatroomPage() {
  const { account, view, recipient } = Route.useSearch();
  return (
    <YaarzoChat
      initialRecipient={recipient}
      initialAccount={account}
      initialSection={view === "messages" ? "Direct Messages" : undefined}
    />
  );
}
