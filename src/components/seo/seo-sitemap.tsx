import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { seoContentPath } from "@/lib/seo/seo.constants";
import { getSeoSitemapOverview } from "@/lib/seo/seo.functions";
import { loadError, type SeoScope } from "./use-seo-action";
import { formatSeoDate, SeoNotice, SeoPanel, seoTypeLabel } from "./seo-ui";

export function SeoSitemap({ scope }: { scope: SeoScope }) {
  const load = useServerFn(getSeoSitemapOverview);
  const query = useQuery({ queryKey: [...scope, "sitemap"], queryFn: () => load(), retry: false });
  if (query.isPending) return <p role="status">Loading sitemap…</p>;
  if (query.isError) return <SeoNotice tone="error">{loadError(query.error)}</SeoNotice>;
  const { included, excluded } = query.data;
  return (
    <div className="space-y-6">
      <SeoNotice tone="info">
        The sitemap at /sitemap.xml lists the home, chatroom and games pages, the blog (once it has
        posts) and every published page that search engines may index. Drafts, pages in review,
        archived pages and pages hidden from search are left out.
      </SeoNotice>
      <SeoPanel
        title={`Included (${included.length})`}
        description="Published and open to search engines."
      >
        {included.length === 0 ? (
          <p className="text-sm text-muted-foreground">No SEO pages are published yet.</p>
        ) : (
          <ul className="divide-y">
            {included.map((entry) => (
              <li
                key={`${entry.contentType}:${entry.slug}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm"
              >
                <span className="truncate">{seoContentPath(entry.contentType, entry.slug)}</span>
                <span className="text-muted-foreground">
                  {seoTypeLabel(entry.contentType)} · changed {formatSeoDate(entry.lastModified)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SeoPanel>
      <SeoPanel
        title={`Published but left out (${excluded.length})`}
        description="Still viewable by visitors, not listed for search engines."
      >
        {excluded.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is excluded.</p>
        ) : (
          <ul className="divide-y">
            {excluded.map((entry) => (
              <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                <span className="truncate">{entry.title}</span>
                <span className="text-muted-foreground">{entry.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </SeoPanel>
    </div>
  );
}
