import {
  createFileRoute,
  notFound,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { DIAGNOSTIC_WATCHDOG_SCRIPT } from "@/lib/dev/diagnostic-watchdog";

// Compile-time gate: production never loads the diagnostic or reads its session.
const TestPage = import.meta.env.DEV
  ? lazy(() => import("@/components/dev/secure-auth-test-page"))
  : null;

export const Route = createFileRoute("/chatroom_/dev/secure-auth-test")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Yaarzo — Development Authentication Test" },
      {
        name: "description",
        content: "Isolated development-only secure WebSocket authentication diagnostic.",
      },
      { property: "og:title", content: "Yaarzo — Development Authentication Test" },
      {
        property: "og:description",
        content: "Isolated development-only authentication diagnostic.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    // Runs from the page's own HTML, independent of the app's scripts and providers.
    scripts: import.meta.env.DEV ? [{ children: DIAGNOSTIC_WATCHDOG_SCRIPT }] : [],
  }),
  pendingComponent: DevelopmentLoading,
  errorComponent: DevelopmentError,
  component: DevelopmentTest,
});

function DevelopmentTest() {
  useEffect(() => {
    // In-app navigation does not run the inline copy; the script ignores a second start.
    if (import.meta.env.DEV) new Function(DIAGNOSTIC_WATCHDOG_SCRIPT)();
  }, []);
  if (!TestPage) return <DevelopmentUnavailable />;
  // Suspense still code-splits the development component, but SSR now sends the
  // actual diagnostic instead of depending on browser JavaScript for first paint.
  return (
    <Suspense fallback={<DevelopmentLoading />}>
      <TestPage />
    </Suspense>
  );
}

function DevelopmentLoading() {
  return (
    <main
      data-secure-auth-diagnostic="fallback"
      style={{ visibility: "visible" }}
      className="min-h-screen bg-background px-6 py-12 text-foreground"
    >
      <h1 className="text-2xl font-bold">Secure WebSocket authentication test</h1>
      <p role="status" className="mt-4">
        Loading development diagnostic. No connection has been opened.
      </p>
      <p className="mt-3">If loading does not finish, reload this development preview.</p>
    </main>
  );
}

function DevelopmentUnavailable() {
  return (
    <main
      data-secure-auth-diagnostic="fallback"
      style={{ visibility: "visible" }}
      className="min-h-screen bg-background px-6 py-12 text-foreground"
    >
      <h1 className="text-2xl font-bold">Development diagnostic unavailable</h1>
      <p className="mt-4">This diagnostic is available only in the running development preview.</p>
    </main>
  );
}

function DevelopmentError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const detail = (error instanceof Error ? error.message : "Unknown error")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[redacted]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]")
    .slice(0, 200);
  return (
    <main
      data-secure-auth-diagnostic="fallback"
      style={{ visibility: "visible" }}
      className="min-h-screen bg-background px-6 py-12 text-foreground"
    >
      <h1 className="text-2xl font-bold">The development diagnostic could not load</h1>
      <p role="alert" className="mt-4">
        Reload the development preview or retry. No authentication result is confirmed.
      </p>
      <p className="mt-3 break-words text-sm">Error: {detail}</p>
      <button
        className="mt-6 rounded-md bg-primary px-4 py-2 text-primary-foreground"
        onClick={() => {
          void router.invalidate().then(reset);
        }}
      >
        Retry diagnostic
      </button>
    </main>
  );
}
