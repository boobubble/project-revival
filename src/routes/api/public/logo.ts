import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_BRAND } from "@/lib/branding";

// Public, read-only: serves the saved website logo, or sends the browser to the built-in one.
export const Route = createFileRoute("/api/public/logo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { readLogoState, loadLogo } = await import("@/lib/branding.server");
        const state = await readLogoState();
        const logo = state.custom ? await loadLogo() : null;
        if (!logo)
          return new Response(null, {
            status: 302,
            headers: { Location: DEFAULT_BRAND.logoUrl, "Cache-Control": "no-store" },
          });
        const versioned = new URL(request.url).searchParams.get("v") === String(state.version);
        return new Response(logo.bytes.buffer as ArrayBuffer, {
          headers: {
            "Content-Type": logo.type,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "no-cache",
          },
        });
      },
    },
  },
});
