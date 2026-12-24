import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  Bell,
  ChevronRight,
  CircleUser,
  MessageCircle,
  Pencil,
  Settings,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatActionIcon } from "@/components/chat/chat-action-icon";
import { useOptionalChat } from "@/components/chat/chat-context";
import { ProfileSettings } from "@/components/chat/chat-tools";
import type { SocialProfile } from "@/lib/social/contracts";
import { profileImageUrl } from "@/lib/chat/profile-assets";
import { XpSummary } from "./xp-summary";

export function ProfileHub({
  profile,
  stats,
  children,
}: {
  profile: SocialProfile | undefined;
  stats: Record<string, number>;
  children: ReactNode;
}) {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const chat = useOptionalChat();
  const editor = useRef<HTMLDivElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const searchTab = search["tab"];
  const tab = searchTab === "more" ? "more" : "account";
  useEffect(() => {
    if (tab !== "account" || !focusTarget) return;
    editor.current?.querySelector<HTMLElement>(`#${focusTarget}`)?.focus();
    setFocusTarget(null);
  }, [tab, focusTarget]);
  const focusField = (id: string) => {
    setFocusTarget(id);
    void navigate({
      to: "/social/$section",
      params: { section: "profile" },
      search: { tab: "account" },
      replace: true,
    });
  };
  if (!profile) return <>{children}</>;
  return (
    <section className="profile-hub space-y-5" aria-label="My Profile account hub">
      <header className="profile-hub-header overflow-hidden rounded-2xl border border-border bg-card">
        <div className="profile-hub-cover relative h-32 overflow-hidden sm:h-44" aria-hidden="true">
          {profileImageUrl(profile.coverUrl) ? (
            <div className="absolute inset-0">
              <img
                src={profileImageUrl(profile.coverUrl)!}
                alt=""
                className="size-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-card via-card/50 to-transparent" />
            </div>
          ) : (
            <svg
              viewBox="0 0 800 180"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 size-full"
              focusable="false"
            >
              <path
                d="M0 150 70 90 130 110 200 40 260 80 360 20 470 90 530 60 620 120 700 50 800 100V180H0Z"
                fill="currentColor"
                opacity=".12"
              />
              <path
                d="M-80 180 220 0M80 180 380 0M240 180 540 0M400 180 700 0M560 180 860 0"
                fill="none"
                stroke="currentColor"
                opacity=".12"
                strokeWidth="2"
              />
            </svg>
          )}
          <span className="absolute right-5 top-5 text-xs font-bold uppercase tracking-[.25em]">
            Your Yaarzo space
          </span>
        </div>
        <div className="relative px-5 pb-5 sm:px-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="profile-ring -mt-10 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-secondary text-2xl font-bold text-primary sm:size-28">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  width={112}
                  height={112}
                  fetchPriority="high"
                  className="size-full object-cover"
                />
              ) : (
                profile.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <Button variant="outline" onClick={() => focusField("profile-name")}>
              <ChatActionIcon icon={Pencil} purpose="Profile" />
              Edit Profile
            </Button>
          </div>
          <div className="mt-4 grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-2">
              <h2 className="break-words font-display text-2xl font-bold">{profile.name}</h2>
              <p className="break-words text-sm text-muted-foreground">
                {profile.username ? `@${profile.username}` : "Yaarzo member"}
              </p>
              <XpSummary xp={profile.xp} compact />
              {chat?.me.kind === "user" && chat.presence.some((p) => p.userId === profile.id) ? (
                <p className="text-xs text-success">● Online now</p>
              ) : null}
              <p className="max-w-prose whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {profile.bio || "Add a little about yourself in your profile information."}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 self-start" aria-label="Profile statistics">
              {[
                ["contributions", "Posts"],
                ["friends", "Friends"],
              ].map(([key, label]) =>
                key && stats[key] !== undefined ? (
                  <div
                    key={key}
                    className="min-w-20 rounded-xl border border-border bg-background px-4 py-3 text-center"
                  >
                    <p className="text-lg font-bold">{stats[key]?.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </header>
      <nav
        aria-label="Profile sections"
        className="profile-hub-tabs flex gap-2 border-b border-border pb-2"
      >
        <Button asChild variant={tab === "account" ? "default" : "ghost"}>
          <Link
            to="/social/$section"
            params={{ section: "profile" }}
            search={{ tab: "account" }}
            aria-current={tab === "account" ? "page" : undefined}
          >
            <ChatActionIcon icon={CircleUser} purpose="Profile" />
            Account
          </Link>
        </Button>
        <Button asChild variant={tab === "more" ? "default" : "ghost"}>
          <Link
            to="/social/$section"
            params={{ section: "profile" }}
            search={{ tab: "more" }}
            aria-current={tab === "more" ? "page" : undefined}
          >
            <ChatActionIcon icon={Settings} purpose="Settings" />
            More
          </Link>
        </Button>
      </nav>
      {tab === "account" ? (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)]">
          <section
            className="profile-settings-card self-start overflow-hidden rounded-xl border border-border bg-card"
            aria-label="Account settings"
          >
            <h3 className="border-b border-border px-4 py-4 font-bold">Account information</h3>
            {[
              ["Edit Profile Information", "profile-name"],
              ["Edit Username", "profile-username"],
              ["Edit About Me", "profile-bio"],
            ].map(([label, id]) => (
              <Button
                key={id}
                variant="ghost"
                className="profile-setting-row h-auto min-h-14 w-full justify-start rounded-none border-b border-border px-4 text-left"
                onClick={() => id && focusField(id)}
              >
                <ChatActionIcon icon={Pencil} purpose="Profile" />
                <span className="min-w-0 flex-1 whitespace-normal">{label}</span>
                <ChevronRight className="size-4 shrink-0" />
              </Button>
            ))}
            <p className="px-4 py-4 text-xs leading-5 text-muted-foreground">
              Relationship, mood, email and password editing are not available in the existing
              profile service. Avatar and cover uploads are available in the edit panel on the
              right. No account data is changed by these unavailable options.
            </p>
          </section>
          <div
            ref={editor}
            className="profile-editor-card min-w-0 rounded-xl border border-border bg-card p-5"
          >
            <h3 className="mb-4 font-bold">Edit your profile</h3>
            {children}
          </div>
        </div>
      ) : (
        <section
          className="profile-settings-card overflow-hidden rounded-xl border border-border bg-card"
          aria-label="More profile options"
        >
          <h3 className="border-b border-border px-4 py-4 font-bold">
            Your activity & connections
          </h3>
          {[
            { label: "XP & Activity", section: "wallet", icon: Trophy },
            { label: "Communities", section: "communities", icon: Users },
            { label: "Friend Requests", section: "friend-requests", icon: Users },
            { label: "Notifications", section: "notifications", icon: Bell },
          ].map(({ label, section, icon }) => (
            <Button
              key={section}
              asChild
              variant="ghost"
              className="profile-setting-row h-auto min-h-14 w-full justify-start rounded-none border-b border-border px-4"
            >
              <Link to="/social/$section" params={{ section }} search={{}}>
                <ChatActionIcon icon={icon} purpose={label} />
                <span className="flex-1">{label}</span>
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          ))}
          <Button
            asChild
            variant="ghost"
            className="profile-setting-row h-auto min-h-14 w-full justify-start rounded-none border-b border-border px-4"
          >
            <Link to="/chatroom" search={{ view: "messages" }}>
              <ChatActionIcon icon={MessageCircle} purpose="Direct Messages" />
              <span className="flex-1">Direct Messages</span>
              <ChevronRight className="size-4" />
            </Link>
          </Button>
          {chat?.me.kind === "user" ? (
            <>
              <Button
                variant="ghost"
                className="profile-setting-row h-auto min-h-14 w-full justify-start rounded-none px-4"
                onClick={() => setSettingsOpen(true)}
              >
                <ChatActionIcon icon={Shield} purpose="Settings" />
                <span className="flex-1">Settings & Account</span>
                <ChevronRight className="size-4" />
              </Button>
              <ProfileSettings open={settingsOpen} onOpenChange={setSettingsOpen} hideTrigger />
            </>
          ) : null}
        </section>
      )}
    </section>
  );
}
