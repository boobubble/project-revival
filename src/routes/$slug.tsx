import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { SeoArticle, SeoNotFound, SeoPublicShell } from "@/components/seo/seo-article";
import { buildSeoHead, buildSeoPage } from "@/lib/seo/seo.metadata";
import { getPublicSeoContent } from "@/lib/seo/seo.public.functions";

const pageQuery = (slug: string) =>
  queryOptions({
    queryKey: ["seo-public", "landing_page", slug],
    queryFn: async () => {
      const result = await getPublicSeoContent({ data: { slug, contentType: "landing_page" } });
      // Drafts, pages in review and archived pages are indistinguishable from pages that never existed.
      if (!result.content) throw notFound();
      return { content: result.content, origin: result.origin };
    },
    staleTime: 60_000,
    retry: false,
  });

export const Route = createFileRoute("/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(pageQuery(params.slug)),
  head: ({ loaderData }) => {
    if (!loaderData)
      return {
        meta: [
          { title: "Page not found — Yaarzo" },
          { name: "description", content: "This page is not available." },
          { name: "robots", content: "noindex, nofollow" },
        ],
      };
    return buildSeoHead(buildSeoPage(loaderData.content, loaderData.origin));
  },
  component: PublishedPage,
  notFoundComponent: () => <SeoNotFound kind="page" />,
  errorComponent: PageError,
});

function PageError({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <SeoPublicShell>
      <p role="alert" className="py-16 text-center text-muted-foreground">
        This page could not be loaded. Please try again shortly.
      </p>
    </SeoPublicShell>
  );
}

function PublishedPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(pageQuery(slug));
  const page = buildSeoPage(data.content, data.origin);
  return (
    <SeoPublicShell>
      <SeoArticle
        data={{
          contentType: page.content.contentType,
          languageCode: page.content.languageCode,
          countryCode: page.content.countryCode,
          direction: page.direction,
          document: page.document,
          media: page.media,
          links: page.links,
          publishedAt: page.content.originalPublishedAt,
          updatedAt: page.content.lastMeaningfulUpdateAt,
          category: page.content.category,
        }}
      />
    </SeoPublicShell>
  );
}
