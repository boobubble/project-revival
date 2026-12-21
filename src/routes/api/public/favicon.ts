import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_FAVICON } from "@/lib/favicon";

// Public, read-only: serves the saved browser-tab icon, or sends the browser to the built-in one.
export const Route = createFileRoute("/api/public/favicon")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { readFaviconState, loadFaviconBytes } = await import("@/lib/favicon.server");
        const state = await readFaviconState();
        const bytes = state.custom ? await loadFaviconBytes() : null;
        if (!bytes)
          return new Response(null, {
            status: 302,
            headers: { Location: DEFAULT_FAVICON, "Cache-Control": "no-store" },
          });
        const versioned = new URL(request.url).searchParams.get("v") === String(state.version);
        return new Response(bytes.buffer as ArrayBuffer, {
          headers: {
            "Content-Type": "image/png",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
          },
        });
      },
    },
  },
});
