import { createFileRoute } from "@tanstack/react-router";
import { SEO_CANONICAL_ORIGIN } from "@/lib/seo/seo.constants";
import { buildSitemapXml } from "@/lib/seo/seo.metadata";

// Lists fixed public pages and every published page that search engines may index.
// Drafts, pages in review, archived pages and published pages marked "noindex" are never listed.
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { loadSitemapEntries } = await import("@/lib/seo/seo.public.server");
        const entries = await loadSitemapEntries();
        // /chatroom and /games are noindex app shells — never list them, so the
        // sitemap only advertises pages we want ranked.
        const fixed: Array<{ path: string; lastModified: string | null }> = [
          { path: "/", lastModified: null },
        ];
        if (entries.some((entry) => entry.path.startsWith("/blog/")))
          fixed.push({ path: "/blog", lastModified: null });
        return new Response(buildSitemapXml(SEO_CANONICAL_ORIGIN, [...fixed, ...entries]), {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=600",
          },
        });
      },
    },
  },
});
