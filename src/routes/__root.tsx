import { Toaster } from "@/components/ui/sonner";
import { getFaviconState } from "@/lib/favicon.functions";
import { getLogoState } from "@/lib/branding.functions";
import { logoHref } from "@/lib/branding";
import { ActiveLogoProvider } from "@/components/branding/brand-logo";
import { faviconHref } from "@/lib/favicon";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  redirect,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import chatroomThemesCss from "../components/chat/chatroom-themes.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { ChatAuthState } from "@/components/chat/auth-state";
import { ChatThemeProvider } from "@/components/chat/chat-theme-context";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { NotificationFavicon } from "@/components/notifications/notification-favicon";
import { getThemeBootstrap } from "@/lib/themes.functions";
import { darkDefaults, resolveTheme, themeArea } from "@/lib/themes";
import { SEO_CANONICAL_ORIGIN } from "@/lib/seo/seo.constants";
import { getPublicSystemRuntime } from "@/lib/system/runtime.functions";
import { getInstallationStatus } from "@/lib/system/installation.functions";
import { shouldOpenInstaller } from "@/lib/system/deployment";
import { SystemRuntimeProvider } from "@/components/admin/system-runtime";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ location }) => {
    const status = await getInstallationStatus();
    if (shouldOpenInstaller(status.mode, status.installed, location.pathname))
      throw redirect({ to: "/install" });
    return { installationStatus: status };
  },
  loader: async ({ context }) => {
    if (
      context.installationStatus.mode === "independent" &&
      !context.installationStatus.installed
    ) {
      return {
        defaults: darkDefaults,
        available: false,
        personal: { public: null, application: null },
        favicon: undefined,
        logo: undefined,
        systemRuntime: { websocket: null, multiplayer: null, application: null },
      };
    }
    const [theme, favicon, logo, systemRuntime] = await Promise.all([
      getThemeBootstrap(),
      getFaviconState(),
      getLogoState(),
      getPublicSystemRuntime(),
    ]);
    return { ...theme, favicon, logo, systemRuntime };
  },
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Yaarzo" },
      { name: "description", content: "Yaarzo community chat." },
      { name: "author", content: "Yaarzo" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "stylesheet",
        href: chatroomThemesCss,
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@500;600;700;800&display=swap",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap",
      },
      { rel: "icon", href: faviconHref(loaderData?.favicon), type: "image/png" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        // Organization + WebSite schema on every public page; "<"/">" escaped so
        // the JSON can never break out of the script tag.
        children: JSON.stringify([
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "Yaarzo",
            url: `${SEO_CANONICAL_ORIGIN}/`,
            logo: `${SEO_CANONICAL_ORIGIN}/yaarzo-logo.png`,
            sameAs: [
              `${SEO_CANONICAL_ORIGIN}/chatroom`,
              `${SEO_CANONICAL_ORIGIN}/games`,
              `${SEO_CANONICAL_ORIGIN}/blog`,
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Yaarzo",
            url: `${SEO_CANONICAL_ORIGIN}/`,
          },
        ])
          .replace(/</g, "\\u003c")
          .replace(/>/g, "\\u003e"),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const initial = Route.useLoaderData();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const area = themeArea(path);
  const theme = resolveTheme(
    initial?.personal[area] ?? (area === "application" ? initial?.personal.public : null),
    initial?.defaults[area],
  );
  return (
    <html
      lang="en"
      className={`${theme} theme-neon`}
      data-yaarzo-appearance={theme}
      style={{ colorScheme: theme }}
    >
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const initial = Route.useLoaderData();
  const { installationStatus } = Route.useRouteContext();
  if (installationStatus.mode === "independent" && !installationStatus.configured)
    return (
      <QueryClientProvider client={queryClient}>
        <Outlet />
      </QueryClientProvider>
    );

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <ChatAuthState>
        <NotificationFavicon href={faviconHref(initial?.favicon)} />
        <ThemeProvider initial={initial}>
          <Toaster />
          <ChatThemeProvider>
            <SystemRuntimeProvider value={initial.systemRuntime}>
              <ActiveLogoProvider value={logoHref(initial?.logo)}>
                <Outlet />
              </ActiveLogoProvider>
            </SystemRuntimeProvider>
          </ChatThemeProvider>
        </ThemeProvider>
      </ChatAuthState>
    </QueryClientProvider>
  );
}
