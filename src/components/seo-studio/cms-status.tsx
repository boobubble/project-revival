import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { getSeoContent } from "@/lib/seo/seo.functions";
import { SEO_CANONICAL_ORIGIN } from "@/lib/seo/seo.constants";
import { Button } from "@/components/ui/button";
export function StudioCmsStatus({ contentId }: { contentId: string }) {
  const load = useServerFn(getSeoContent);
  const query = useQuery({
    queryKey: ["seo-studio-cms", contentId],
    queryFn: () => load({ data: { id: contentId } }),
    retry: false,
  });
  return (
    <section className="mt-3 space-y-3 rounded-lg border p-4">
      <h3 className="font-semibold">CMS Preview · Publishing Approval · Publishing History</h3>
      {query.isPending && <p role="status">Loading saved CMS draft…</p>}
      {query.isError && (
        <p role="alert">CMS draft could not load. No publishing action was taken.</p>
      )}
      {query.data && (
        <>
          {query.data.content.status === "published" && (
            <a
              className="text-primary underline"
              href={`${SEO_CANONICAL_ORIGIN}${query.data.content.contentType === "blog_post" ? "/blog/" : "/"}${query.data.content.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              Open published page
            </a>
          )}
          <p className="text-sm">
            {query.data.content.status} · revision {query.data.latest.revisionNumber}
          </p>
          <details>
            <summary>CMS Preview</summary>
            <h4 className="mt-2 font-bold">{query.data.document.title}</h4>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">
              {JSON.stringify(query.data.document, null, 2)}
            </pre>
          </details>
          <p className="text-xs">
            {query.data.approvals.length} saved approval decisions · {query.data.history.length}{" "}
            history entries. Exact revision and checksum must be approved separately in the CMS.
          </p>
          {query.data.history.map((h) => (
            <p key={h.id} className="text-xs">
              {h.action} · {h.createdAt}
            </p>
          ))}
        </>
      )}
      <Button asChild variant="outline">
        <Link to="/admin/$section" params={{ section: "landing-pages" }}>
          Open CMS review
        </Link>
      </Button>
    </section>
  );
}
