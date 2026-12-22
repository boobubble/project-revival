import { createFileRoute, redirect } from "@tanstack/react-router";

import { YaarzoChat } from "@/components/chat/yaarzo-screen";
import { SEO_CANONICAL_ORIGIN } from "@/lib/seo/seo.constants";

export const Route = createFileRoute("/chatroom")({
  validateSearch: (
    value: Record<string, unknown>,
  ): { account?: "signin" | "signup"; view?: string } => ({
    ...(value["account"] === "signin" || value["account"] === "signup"
      ? { account: value["account"] }
      : {}),
    ...(typeof value["view"] === "string" ? { view: value["view"] } : {}),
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
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ChatroomPage,
});

function ChatroomPage() {
  const { account, view } = Route.useSearch();
  return (
    <YaarzoChat
      initialAccount={account}
      initialSection={view === "messages" ? "Direct Messages" : undefined}
    />
  );
}
