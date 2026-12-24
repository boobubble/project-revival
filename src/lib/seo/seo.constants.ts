// Shared, client-safe constants for the SEO content manager. The reserved slug list mirrors the
// database function seo_private_reserved_slugs(); the database stays the final authority.
export const SEO_RESERVED_SLUGS = [
  "admin",
  "account",
  "chatroom",
  "games",
  "install",
  "reset-password",
  "blog",
  "social",
  "api",
  "dev",
  "sitemap",
  "robots",
  "favicon",
  "downloads",
  "assets",
  "static",
  "public",
  "login",
  "logout",
  "signin",
  "signup",
  "auth",
  "settings",
  "index",
  "null",
  "undefined",
  "serverfn",
  "health",
  "ready",
  "chat",
  "www",
] as const;

export const SEO_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SEO_SLUG_MIN = 3;
export const SEO_SLUG_MAX = 80;

export const SEO_CONTENT_TYPES = ["landing_page", "blog_post"] as const;
export const SEO_STATUSES = ["draft", "in_review", "published", "archived"] as const;
export const SEO_DECISIONS = ["approved", "rejected", "revoked"] as const;
export const SEO_MEDIA_ROLES = ["hero", "body", "thumbnail", "og"] as const;
export const SEO_MEDIA_STATUSES = ["staged", "published", "archived"] as const;
export const SEO_RELATION_TYPES = ["related", "contextual"] as const;

export const SEO_LANGUAGES = [
  { code: "en", label: "English", dir: "ltr" },
  { code: "hi", label: "Hindi", dir: "ltr" },
  { code: "hi-Latn", label: "Hinglish", dir: "ltr" },
  { code: "ur", label: "Urdu", dir: "rtl" },
  { code: "ur-Latn", label: "Roman Urdu", dir: "ltr" },
] as const;

export const SEO_COUNTRIES = [
  { code: "IN", label: "India" },
  { code: "PK", label: "Pakistan" },
  { code: "US", label: "USA" },
  { code: "GB", label: "UK" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
] as const;

/** In-app destinations that exist today. A call-to-action may only point at one of these or at CMS content. */
export const SEO_VERIFIED_DESTINATIONS = ["/", "/chatroom", "/games", "/blog"] as const;

export const SEO_GENERIC_ANCHORS = [
  "click here",
  "here",
  "read more",
  "link",
  "this link",
  "more",
  "learn more",
] as const;

export const SEO_LIMITS = {
  titleMax: 70,
  metaTitleMax: 60,
  metaDescriptionMin: 50,
  metaDescriptionMax: 160,
  thinContentWords: 300,
  keywordDensity: 0.04,
} as const;

export const SEO_MEDIA_MAX_BYTES = 15 * 1024 * 1024;
export const SEO_MEDIA_MAX_DIMENSION = 12000;
export const SEO_MEDIA_PRIVATE_BUCKET = "seo-media-private";
export const SEO_MEDIA_PUBLIC_BUCKET = "seo-media-public";
export const SEO_MEDIA_PUBLIC_ROUTE = "/api/public/seo-media";
/** Canonical production origin supplied by the site owner; previews use the same public metadata. */
export const SEO_CANONICAL_ORIGIN = "https://yaarzo.com";
/**
 * Default share card: the branded 1200x630 card, served from the public root.
 * Note: SVG cards render on Facebook, WhatsApp, Discord and Google;
 * Twitter/X ignores non-PNG/JPEG og:image, so swap this to a raster PNG
 * of the same artwork when one is produced. The logo stays as a fallback.
 */
/**
 * Default share card: the branded 1:1 artwork committed at /og-image.png.
 * Raster PNG (not SVG) so Twitter/X cards also render it.
 */
export const SEO_OG_IMAGE_URL = `${SEO_CANONICAL_ORIGIN}/og-image.png`;

/** Admin sections handled by the SEO workspace instead of the generic catalog. */
export const SEO_ADMIN_SECTIONS = [
  "seo",
  "keyword-research",
  "keyword-bank",
  "keyword-clusters",
  "competitor-keywords",
  "keyword-mapping",
  "ranking-tracker",
  "keyword-opportunities",
  "landing-pages",
  "blog",
  "categories",
  "seo-media",
  "seo-approvals",
  "seo-reviews",
  "sitemap",
] as const;
export type SeoAdminSection = (typeof SEO_ADMIN_SECTIONS)[number];
export function isSeoAdminSection(section: string): section is SeoAdminSection {
  return (SEO_ADMIN_SECTIONS as readonly string[]).includes(section);
}

export function languageLabel(code: string): string {
  return SEO_LANGUAGES.find((l) => l.code === code)?.label ?? code;
}
export function languageDirection(code: string): "ltr" | "rtl" {
  return SEO_LANGUAGES.find((l) => l.code === code)?.dir ?? "ltr";
}
export function countryLabel(code: string | null): string {
  if (!code) return "All countries";
  return SEO_COUNTRIES.find((c) => c.code === code)?.label ?? code;
}

/** Public path of a piece of content. Landing pages live at the root, posts under /blog. */
export function seoContentPath(contentType: string, slug: string): string {
  return contentType === "blog_post" ? `/blog/${slug}` : `/${slug}`;
}
