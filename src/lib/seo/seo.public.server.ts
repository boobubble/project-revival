import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { SEO_RESERVED_SLUGS, SEO_SLUG_PATTERN, seoContentPath } from "./seo.constants";
import {
  seoDocumentSchema,
  seoPublicContentSchema,
  seoPublicListSchema,
  seoSitemapSchema,
} from "./seo.schemas";
import type { SeoContentType, SeoPublicContent, SeoPublicList } from "./seo.types";

type RpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/** Visitor-level client: it can only call the three read-only functions that return published content. */
function publicClient(): RpcClient | null {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  }) as unknown as RpcClient;
}

export function isPublicSlug(slug: string): boolean {
  return (
    slug.length >= 3 &&
    slug.length <= 80 &&
    SEO_SLUG_PATTERN.test(slug) &&
    !(SEO_RESERVED_SLUGS as readonly string[]).includes(slug)
  );
}

/** Published content only. Drafts, pages in review and archived pages all come back as null. */
export async function loadPublicContent(
  slug: string,
  contentType: SeoContentType,
): Promise<SeoPublicContent | null> {
  if (!isPublicSlug(slug)) return null;
  const client = publicClient();
  if (!client) return null;
  const { data, error } = await client.rpc("seo_get_public_content", {
    _slug: slug,
    _content_type: contentType,
  });
  if (error || data === null) return null;
  const parsed = seoPublicContentSchema.safeParse(data);
  if (!parsed.success) return null;
  // Images and links arrive resolved in their own lists, so the stored copies are not sent on.
  const document = seoDocumentSchema.safeParse({
    ...(parsed.data.document as Record<string, unknown>),
    media: [],
    relations: [],
  });
  return document.success ? { ...parsed.data, document: document.data } : null;
}

export async function loadPublicList(
  contentType: SeoContentType,
  categorySlug: string | null,
  page: number,
): Promise<SeoPublicList> {
  const client = publicClient();
  if (!client) return { rows: [], hasMore: false };
  const { data, error } = await client.rpc("seo_list_public_content", {
    _content_type: contentType,
    _category_slug: categorySlug,
    _page: page,
  });
  if (error) return { rows: [], hasMore: false };
  const parsed = seoPublicListSchema.safeParse(data);
  return parsed.success ? parsed.data : { rows: [], hasMore: false };
}

export async function loadSitemapEntries(): Promise<
  Array<{ path: string; lastModified: string | null }>
> {
  const client = publicClient();
  if (!client) return [];
  const { data, error } = await client.rpc("seo_public_sitemap", {});
  if (error) return [];
  const parsed = seoSitemapSchema.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.map((entry) => ({
    path: seoContentPath(entry.contentType, entry.slug),
    lastModified: entry.lastModified,
  }));
}
