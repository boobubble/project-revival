import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { z } from "zod";
import { SeoPublicShell } from "@/components/seo/seo-article";
import {
  SEO_CANONICAL_ORIGIN,
  SEO_MEDIA_PUBLIC_ROUTE,
  SEO_OG_IMAGE_URL,
  languageDirection,
} from "@/lib/seo/seo.constants";
import { seoPublicMediaUrl } from "@/lib/seo/seo.media";
import { listPublicSeoContent } from "@/lib/seo/seo.public.functions";

const searchSchema = z.object({
  page: z.number().int().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
});

const blogList = (page: number, category: string | null) =>
  queryOptions({
    queryKey: ["seo-public", "blog", page, category],
    queryFn: () => listPublicSeoContent({ data: { contentType: "blog_post", page, category } }),
    staleTime: 60_000,
  });

const clampPage = (page: number | undefined) => Math.min(Math.max(page ?? 0, 0), 1000);
const cleanCategory = (category: string | undefined) =>
  category && /^[a-z0-9-]{2,80}$/.test(category) ? category : null;

const DESCRIPTION =
  "Guides and stories from Yaarzo about online chatrooms, making friends, communities, poetry and shayari.";

export const Route = createFileRoute("/blog/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({
    page: clampPage(search.page),
    category: cleanCategory(search.category),
  }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(blogList(deps.page, deps.category)),
  head: ({ loaderData }) => {
    const empty = !loaderData || loaderData.list.rows.length === 0;
    return {
      meta: [
        { title: "Yaarzo Blog — Chatrooms, Friendship and Community" },
        { name: "description", content: DESCRIPTION },
        { property: "og:title", content: "Yaarzo Blog — Chatrooms, Friendship and Community" },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SEO_CANONICAL_ORIGIN}/blog` },
        { property: "og:image", content: SEO_OG_IMAGE_URL },
        { property: "og:site_name", content: "Yaarzo" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: SEO_OG_IMAGE_URL },
        // An empty list is not worth indexing; it becomes indexable once posts are published.
        { name: "robots", content: empty ? "noindex, follow" : "index, follow" },
      ],
      links: loaderData ? [{ rel: "canonical", href: `${loaderData.origin}/blog` }] : [],
    };
  },
  component: BlogIndex,
  errorComponent: BlogError,
  notFoundComponent: () => (
    <SeoPublicShell>
      <p className="py-16 text-center text-muted-foreground">Nothing here yet.</p>
    </SeoPublicShell>
  ),
});

function BlogError({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <SeoPublicShell>
      <p role="alert" className="py-16 text-center text-muted-foreground">
        The blog could not be loaded. Please try again shortly.
      </p>
    </SeoPublicShell>
  );
}

function BlogIndex() {
  const deps = Route.useLoaderDeps();
  const { data } = useSuspenseQuery(blogList(deps.page, deps.category));
  const { rows, hasMore } = data.list;
  return (
    <SeoPublicShell>
      <header className="max-w-2xl">
        <p className="text-xs font-bold uppercase text-primary">Yaarzo blog</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold md:text-4xl">
          Stories and guides for better conversations
        </h1>
        <p className="mt-3 text-muted-foreground">{DESCRIPTION}</p>
      </header>
      {rows.length === 0 ? (
        <p className="mt-12 rounded-lg border bg-card p-6 text-muted-foreground">
          No posts have been published yet. Please check back soon.
        </p>
      ) : (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((post, index) => {
            const image =
              post.images.find((m) => m.role === "thumbnail") ??
              post.images.find((m) => m.role === "hero");
            const src = image ? seoPublicMediaUrl(image.webpPath, SEO_MEDIA_PUBLIC_ROUTE) : null;
            return (
              <li
                key={post.slug}
                className="premium-panel flex flex-col overflow-hidden rounded-lg border bg-card"
              >
                {image && src ? (
                  <img
                    src={src}
                    alt={image.decorative ? "" : image.alt}
                    width={image.width}
                    height={image.height}
                    {...(index === 0
                      ? { fetchPriority: "high" as const }
                      : { loading: "lazy" as const })}
                    className="aspect-video w-full object-cover"
                  />
                ) : null}
                <div
                  className="flex flex-1 flex-col p-4"
                  lang={post.languageCode}
                  dir={languageDirection(post.languageCode)}
                >
                  {post.category ? (
                    <p className="text-xs font-bold uppercase text-primary">{post.category.name}</p>
                  ) : null}
                  <h2 className="mt-1 font-display text-lg font-bold">
                    <Link
                      to="/blog/$slug"
                      params={{ slug: post.slug }}
                      className="hover:text-primary"
                    >
                      {post.title}
                    </Link>
                  </h2>
                  <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted-foreground">
                    {post.summary}
                  </p>
                  <time
                    dateTime={post.originalPublishedAt}
                    className="mt-3 text-xs text-muted-foreground"
                  >
                    {new Date(post.originalPublishedAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {deps.page > 0 || hasMore ? (
        <nav aria-label="Blog pages" className="mt-10 flex justify-between text-sm font-medium">
          {deps.page > 0 ? (
            <Link
              to="/blog"
              search={(prev) => ({ ...prev, page: deps.page - 1 })}
              className="text-primary hover:underline"
            >
              ← Newer posts
            </Link>
          ) : (
            <span />
          )}
          {hasMore ? (
            <Link
              to="/blog"
              search={(prev) => ({ ...prev, page: deps.page + 1 })}
              className="text-primary hover:underline"
            >
              Older posts →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </SeoPublicShell>
  );
}
