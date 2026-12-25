import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicEntry } from "@/components/chat/public-entry";
import { ChatProvider } from "@/components/chat/chat-context";
import { ProfileAccount } from "@/components/chat/chat-parts";

export const Route = createFileRoute("/account")({
  validateSearch: (value: Record<string, unknown>): { mode?: "signin" | "signup" } =>
    value["mode"] === "signup" ? { mode: "signup" } : { mode: "signin" },
  head: () => ({
    meta: [
      { title: "Yaarzo — Your account" },
      { name: "description", content: "Sign in or create your Yaarzo account to join Chatrooms." },
      { property: "og:title", content: "Yaarzo — Your account" },
      { property: "og:description", content: "Join your Yaarzo community." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, follow" },
      { name: "googlebot", content: "noindex, follow" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const { mode } = Route.useSearch();
  return (
    <PublicEntry>
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background p-5 text-foreground">
        <div className="premium-panel w-full max-w-sm rounded-xl border border-border p-6">
          <ChatProvider>
            <ProfileAccount key={mode} initialMode={mode ?? "signin"} publicAccount />
          </ChatProvider>
        </div>
        <Link to="/">Back to homepage</Link>
      </main>
    </PublicEntry>
  );
}
