import { createFileRoute } from "@tanstack/react-router";
import { buildSitemapXml } from "@/lib/seo/seo.metadata";

// Lists the home page, the blog and every published page that search engines may index.
// Drafts, pages in review, archived pages and published pages marked "noindex" are never listed.
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const sandboxHost =
          url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
        const origin = sandboxHost ? `https://${sandboxHost}` : url.origin;
        const { loadSitemapEntries } = await import("@/lib/seo/seo.public.server");
        const entries = await loadSitemapEntries();
        const fixed = [{ path: "/", lastModified: null }];
        if (entries.some((entry) => entry.path.startsWith("/blog/")))
          fixed.push({ path: "/blog", lastModified: null });
        return new Response(buildSitemapXml(origin, [...fixed, ...entries]), {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=600",
          },
        });
      },
    },
  },
});
