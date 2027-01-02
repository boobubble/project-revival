import { BrandLogo } from "@/components/branding/brand-logo";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  BadgeDollarSign,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Coins,
  Command,
  FileText,
  Flag,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Palette,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sticker,
  Trophy,
  Users,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type NavItem = { label: string; slug?: string; icon: LucideIcon; accent: string };
type NavGroup = { label: string; items: NavItem[] };

const adminNavigation: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, accent: "text-primary" },
      { label: "Live Activity", slug: "live-activity", icon: Activity, accent: "text-cyan" },
    ],
  },
  {
    label: "Community",
    items: [
      { label: "Users", slug: "users", icon: Users, accent: "text-highlight" },
      { label: "Messaging Permissions", slug: "messaging-permissions", icon: ShieldCheck, accent: "text-primary" },
      { label: "Profiles", slug: "profiles", icon: HeartHandshake, accent: "text-cyan" },
      { label: "Reports", slug: "reports", icon: Flag, accent: "text-alert" },
      { label: "Moderation", slug: "moderation", icon: ShieldCheck, accent: "text-amber" },
      { label: "Staff & Roles", slug: "staff", icon: Command, accent: "text-success" },
    ],
  },
  {
    label: "Chat management",
    items: [
      { label: "Chatrooms", slug: "chatrooms", icon: MessageSquareText, accent: "text-cyan" },
      {
        label: "Room Moderators",
        slug: "room-moderators",
        icon: ShieldCheck,
        accent: "text-primary",
      },
      {
        label: "Chat Settings",
        slug: "chat-settings",
        icon: Settings,
        accent: "text-muted-foreground",
      },
      { label: "Word & URL Filters", slug: "filters", icon: Flag, accent: "text-alert" },
      { label: "Bots", slug: "bots", icon: Bot, accent: "text-success" },
      { label: "AI Chatroom Members", slug: "ai-chatroom-members", icon: Bot, accent: "text-primary" },
      {
        label: "AI Social Engine",
        slug: "ai-social",
        icon: Sparkles,
        accent: "text-primary",
      },
      { label: "Stickers & Emoji", slug: "stickers", icon: Sticker, accent: "text-highlight" },
    ],
  },
  {
    label: "Content",
    items: [
      { label: "Feed", slug: "feed", icon: FileText, accent: "text-primary" },
      { label: "Competitions", slug: "competitions", icon: Trophy, accent: "text-amber" },
      { label: "Confessions", slug: "confessions", icon: HeartHandshake, accent: "text-highlight" },
      { label: "Poetry / Shayari", slug: "poetry", icon: Sparkles, accent: "text-primary" },
      { label: "Communities", slug: "communities", icon: Users, accent: "text-success" },
      { label: "Radio", slug: "radio", icon: Radio, accent: "text-cyan" },
    ],
  },
  {
    label: "Gamification",
    items: [
      { label: "XP & Levels", slug: "levels", icon: Activity, accent: "text-success" },
      { label: "Achievements", slug: "achievements", icon: Trophy, accent: "text-primary" },
      { label: "Badges", slug: "badges", icon: ShieldCheck, accent: "text-highlight" },
      { label: "Leaderboard", slug: "leaderboard", icon: Trophy, accent: "text-amber" },
      { label: "SEO Studio", slug: "seo-studio", icon: Search, accent: "text-primary" },
      { label: "Rewards", slug: "rewards", icon: Sparkles, accent: "text-cyan" },
    ],
  },
  {
    label: "Monetization",
    items: [
      { label: "Plans", slug: "plans", icon: BadgeDollarSign, accent: "text-primary" },
      { label: "Subscriptions", slug: "subscriptions", icon: WalletCards, accent: "text-success" },
      { label: "Payments", slug: "payments", icon: Coins, accent: "text-amber" },
    ],
  },
  {
    label: "Content & SEO",
    items: [
      ...[
        { label: "Keyword Research", slug: "keyword-research" },
        { label: "Keyword Bank", slug: "keyword-bank" },
        { label: "Keyword Clusters", slug: "keyword-clusters" },
        { label: "Competitor Keywords", slug: "competitor-keywords" },
        { label: "Keyword-to-URL Mapping", slug: "keyword-mapping" },
        { label: "Ranking Tracker", slug: "ranking-tracker" },
        { label: "Keyword Opportunities", slug: "keyword-opportunities" },
      ].map((item) => ({ ...item, icon: Search, accent: "text-primary" })),
      { label: "Landing Pages", slug: "landing-pages", icon: FileText, accent: "text-primary" },
      { label: "Blog", slug: "blog", icon: FileText, accent: "text-cyan" },
      { label: "Categories", slug: "categories", icon: Menu, accent: "text-success" },
      { label: "SEO", slug: "seo", icon: Search, accent: "text-highlight" },
      { label: "Media Library", slug: "seo-media", icon: FileText, accent: "text-cyan" },
      { label: "Approval Queue", slug: "seo-approvals", icon: ShieldCheck, accent: "text-success" },
      { label: "Review Schedule", slug: "seo-reviews", icon: Activity, accent: "text-amber" },
      { label: "Sitemap", slug: "sitemap", icon: Activity, accent: "text-amber" },
    ],
  },
  {
    label: "Platform",
    items: [
      { label: "Notifications", slug: "notifications", icon: Bell, accent: "text-highlight" },
      {
        label: "Branding / Logo Settings",
        slug: "branding",
        icon: Palette,
        accent: "text-primary",
      },
      { label: "Feature Controls", slug: "features", icon: CircleGauge, accent: "text-cyan" },
      { label: "Security", slug: "security", icon: ShieldCheck, accent: "text-success" },
      { label: "System Health", slug: "system", icon: Activity, accent: "text-amber" },
      { label: "Backup", slug: "backup", icon: FileText, accent: "text-muted-foreground" },
      { label: "Activity Logs", slug: "activity-logs", icon: Activity, accent: "text-cyan" },
      { label: "Settings", slug: "settings", icon: Settings, accent: "text-primary" },
      {
        label: "Integrations & API Configuration",
        slug: "integrations",
        icon: Settings,
        accent: "text-primary",
      },
      {
        label: "Appearance / Theme Settings",
        slug: "theme-settings",
        icon: Palette,
        accent: "text-primary",
      },
      {
        label: "Authentication / Social Login",
        slug: "social-login",
        icon: ShieldCheck,
        accent: "text-primary",
      },
    ],
  },
  {
    label: "System Monitoring",
    items: [{ label: "Live Latency Check", slug: "live-latency", icon: Activity, accent: "text-cyan" }],
  },
];

function SidebarContent({
  collapsed,
  closeMobile,
}: {
  collapsed: boolean;
  closeMobile?: () => void;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4">
        <BrandLogo compact />
        {!collapsed && (
          <div>
            <div className="font-display text-sm font-bold text-sidebar-foreground">
              Yaarzo Admin
            </div>
            <div className="text-[10px] font-semibold uppercase text-muted-foreground">
              Control center
            </div>
          </div>
        )}
      </div>
      <nav
        aria-label="Admin navigation"
        className="scrollbar-none flex-1 overflow-y-auto px-2 py-3"
      >
        {adminNavigation.map((group) => (
          <div className="mb-4" key={group.label}>
            {!collapsed && (
              <p className="px-2 pb-1.5 text-[10px] font-bold uppercase text-muted-foreground">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const href = item.slug ? `/admin/${item.slug}` : "/admin";
                const active = pathname === href;
                const Icon = item.icon;
                return item.slug === "integrations" ? (
                  <Link
                    key={item.label}
                    to="/admin/integrations"
                    aria-label={item.label}
                    onClick={closeMobile}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active && "active-glow bg-sidebar-accent text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", item.accent)} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                ) : item.slug ? (
                  <Link
                    key={item.label}
                    to="/admin/$section"
                    params={{ section: item.slug }}
                    aria-label={item.label}
                    onClick={closeMobile}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active && "active-glow bg-sidebar-accent text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", item.accent)} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                ) : (
                  <Link
                    key={item.label}
                    to="/admin"
                    aria-label={item.label}
                    onClick={closeMobile}
                    title={collapsed ? item.label : undefined}
                    activeOptions={{ exact: true }}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active && "active-glow bg-sidebar-accent text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", item.accent)} />
                    {!collapsed && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      {!collapsed && (
        <div className="m-3 rounded-md border border-sidebar-border bg-sidebar-accent/50 p-3">
          <p className="text-xs font-semibold text-sidebar-foreground">Protected system settings</p>
          <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
            Configuration changes require verified super-admin access. Your live Yaarzo project
            stays protected.
          </p>
        </div>
      )}
    </>
  );
}

export function AdminShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navigationSearch, setNavigationSearch] = useState("");
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const currentLabel =
    adminNavigation
      .flatMap((group) => group.items)
      .find((item) => (item.slug ? `/admin/${item.slug}` : "/admin") === pathname)?.label ??
    "Admin";

  useEffect(() => {
    setMobileOpen(false);
    setNavigationSearch("");
  }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prior;
    };
  }, [mobileOpen]);

  return (
    <div className="admin-root min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          "premium-panel fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <SidebarContent collapsed={collapsed} />
        <Button
          variant="outline"
          size="icon"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed((value) => !value)}
          className="absolute -right-4 top-20 size-8 rounded-full bg-card"
        >
          {collapsed ? <ChevronRight /> : <ChevronLeft />}
        </Button>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
          role="presentation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-200 lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <SidebarContent collapsed={false} closeMobile={() => setMobileOpen(false)} />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="absolute right-3 top-3"
        >
          <X />
        </Button>
      </aside>

      <div
        className={cn(
          "min-h-screen transition-[padding] duration-200",
          collapsed ? "lg:pl-16" : "lg:pl-64",
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur-xl md:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu />
          </Button>
          <div className="hidden items-center gap-2 text-sm md:flex">
            <span className="text-muted-foreground">Admin</span>
            <ChevronRight className="size-3 text-muted-foreground" />
            <span className="font-semibold">{currentLabel}</span>
          </div>
          <div className="relative ml-auto hidden w-full max-w-sm md:block">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              aria-label="Search admin"
              placeholder="Search admin…"
              value={navigationSearch}
              onChange={(event) => setNavigationSearch(event.target.value)}
              maxLength={80}
              className="bg-card pl-9"
            />
            {navigationSearch.trim() ? (
              <nav
                aria-label="Admin search results"
                className="absolute inset-x-0 top-full mt-2 max-h-72 overflow-auto rounded-md border border-border bg-card p-2 shadow-lg"
              >
                {adminNavigation
                  .flatMap((group) => group.items)
                  .filter((item) =>
                    item.label.toLowerCase().includes(navigationSearch.trim().toLowerCase()),
                  )
                  .map((item) =>
                    item.slug ? (
                      <Link
                        key={item.label}
                        to="/admin/$section"
                        params={{ section: item.slug }}
                        className="block rounded px-3 py-2 text-sm hover:bg-accent"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <Link
                        key={item.label}
                        to="/admin"
                        className="block rounded px-3 py-2 text-sm hover:bg-accent"
                      >
                        {item.label}
                      </Link>
                    ),
                  )}
                {!adminNavigation.some((group) =>
                  group.items.some((item) =>
                    item.label.toLowerCase().includes(navigationSearch.trim().toLowerCase()),
                  ),
                ) ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">
                    No matching admin sections.
                  </p>
                ) : null}
              </nav>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" aria-label="Notifications" asChild>
            <Link to="/admin/$section" params={{ section: "notifications" }}>
              <Bell />
            </Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-10 gap-2 px-2">
                <span className="brand-mark flex size-7 items-center justify-center rounded-md text-xs font-bold text-primary-foreground">
                  YA
                </span>
                <span className="hidden text-left text-xs sm:block">
                  <span className="block font-semibold">My account</span>
                  <span className="block text-muted-foreground">Access checked per action</span>
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>My account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/social/$section" params={{ section: "profile" }} search={{}}>
                  My Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/account" search={{ mode: "signin" }}>
                  Manage account / sign out
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto w-full max-w-[1600px] p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
