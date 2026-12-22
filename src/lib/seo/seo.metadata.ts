import { languageDirection, seoContentPath, SEO_MEDIA_PUBLIC_ROUTE } from "./seo.constants";
import { seoPublicMediaUrl } from "./seo.media";
import type {
  SeoDocument,
  SeoPublicContent,
  SeoPublicMedia,
  SeoRenderLink,
  SeoRenderMedia,
} from "./seo.types";

export type SeoPage = {
  content: SeoPublicContent;
  document: SeoDocument;
  media: SeoRenderMedia[];
  links: SeoRenderLink[];
  path: string;
  canonical: string;
  origin: string;
  direction: "ltr" | "rtl";
};

export function toRenderMedia(media: SeoPublicMedia[]): SeoRenderMedia[] {
  return media.flatMap((item) => {
    const src = seoPublicMediaUrl(item.webpPath, SEO_MEDIA_PUBLIC_ROUTE);
    if (!src) return [];
    return [
      {
        id: item.id,
        role: item.role,
        position: item.position,
        decorative: item.decorative,
        alt: item.alt,
        src,
        avifSrc: seoPublicMediaUrl(item.avifPath, SEO_MEDIA_PUBLIC_ROUTE),
        width: item.width,
        height: item.height,
        caption: item.caption,
        attribution: item.attribution,
      },
    ];
  });
}

/** Turns a published record into everything a page and its head tags need. */
export function buildSeoPage(content: SeoPublicContent, origin: string): SeoPage {
  const path = seoContentPath(content.contentType, content.slug);
  return {
    content,
    document: content.document,
    media: toRenderMedia(content.media),
    links: content.links.map((link) => ({
      id: link.id,
      slug: link.slug,
      contentType: link.contentType,
      title: link.title,
      summary: link.summary,
      relationType: link.relationType,
    })),
    path,
    canonical: content.document.seo.canonicalUrl || `${origin}${path}`,
    origin,
    direction: languageDirection(content.languageCode),
  };
}

type Head = {
  meta: Array<Record<string, string>>;
  links: Array<Record<string, string>>;
  scripts: Array<{ type: string; children: string }>;
};

export function robotsDirective(noindex: boolean): string {
  return noindex ? "noindex, follow" : "index, follow, max-image-preview:large";
}

export function buildSeoStructuredData(page: SeoPage): Record<string, unknown>[] {
  const { document, content, canonical, origin } = page;
  const image =
    page.media.find((m) => m.role === "og") ?? page.media.find((m) => m.role === "hero");
  const isPost = content.contentType === "blog_post";
  const data: Record<string, unknown>[] = [];
  const main: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": isPost ? "BlogPosting" : "WebPage",
    [isPost ? "headline" : "name"]: document.title,
    description: document.seo.metaDescription,
    inLanguage: content.languageCode,
    url: canonical,
    datePublished: content.originalPublishedAt,
    dateModified: content.lastMeaningfulUpdateAt,
    publisher: { "@type": "Organization", name: "Yaarzo", url: origin },
  };
  if (isPost) {
    main["mainEntityOfPage"] = { "@type": "WebPage", "@id": canonical };
    if (document.authorName) main["author"] = { "@type": "Person", name: document.authorName };
  }
  if (image) main["image"] = `${origin}${image.src}`;
  data.push(main);

  const crumbs = [{ name: "Home", item: `${origin}/` }];
  if (isPost) crumbs.push({ name: "Blog", item: `${origin}/blog` });
  crumbs.push({ name: document.title, item: canonical });
  data.push({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: crumb.item,
    })),
  });

  const questions = document.blocks.flatMap((block) =>
    block.type === "faq" ? block.items.filter((item) => item.question && item.answer) : [],
  );
  if (questions.length > 0)
    data.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: questions.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  return data;
}

export function buildSeoHead(page: SeoPage): Head {
  const { document, content, canonical, origin } = page;
  const title = document.seo.metaTitle || document.title;
  const description = document.seo.metaDescription || document.summary;
  const shareTitle = document.seo.ogTitle || title;
  const shareDescription = document.seo.ogDescription || description;
  const image =
    page.media.find((m) => m.role === "og") ?? page.media.find((m) => m.role === "hero");
  const robots = robotsDirective(document.seo.noindex);
  const meta: Array<Record<string, string>> = [
    { title },
    { name: "description", content: description },
    { name: "robots", content: robots },
    { name: "googlebot", content: robots },
    { property: "og:title", content: shareTitle },
    { property: "og:description", content: shareDescription },
    { property: "og:type", content: content.contentType === "blog_post" ? "article" : "website" },
    { property: "og:url", content: canonical },
    { property: "og:site_name", content: "Yaarzo" },
    { property: "og:locale", content: content.languageCode },
    { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: shareTitle },
    { name: "twitter:description", content: shareDescription },
  ];
  if (image) {
    meta.push({ property: "og:image", content: `${origin}${image.src}` });
    meta.push({ name: "twitter:image", content: `${origin}${image.src}` });
    if (image.alt) meta.push({ property: "og:image:alt", content: image.alt });
  }
  if (content.contentType === "blog_post") {
    meta.push({ property: "article:published_time", content: content.originalPublishedAt });
    meta.push({ property: "article:modified_time", content: content.lastMeaningfulUpdateAt });
  }
  return {
    meta,
    links: [{ rel: "canonical", href: canonical }],
    scripts: buildSeoStructuredData(page).map((entry) => ({
      type: "application/ld+json",
      // "<" is escaped so writer text can never close the script tag.
      children: JSON.stringify(entry).replace(/</g, "\\u003c"),
    })),
  };
}

export function buildSitemapXml(
  origin: string,
  entries: Array<{ path: string; lastModified: string | null }>,
): string {
  const escape = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const rows = entries.map((entry) => {
    const date = entry.lastModified ? new Date(entry.lastModified) : null;
    const lastmod =
      date && !Number.isNaN(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : "";
    return `  <url><loc>${escape(`${origin}${entry.path}`)}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
}
