import {
  SEO_COUNTRIES,
  SEO_GENERIC_ANCHORS,
  SEO_LANGUAGES,
  SEO_LIMITS,
  SEO_RESERVED_SLUGS,
  SEO_SLUG_MAX,
  SEO_SLUG_MIN,
  SEO_SLUG_PATTERN,
  SEO_VERIFIED_DESTINATIONS,
  seoContentPath,
} from "./seo.constants";
import {
  documentLinks,
  documentWords,
  hrefPath,
  isInternalHref,
  isSafeExternalHref,
} from "./seo.document";
import type {
  SeoContentType,
  SeoDocument,
  SeoIssue,
  SeoSettings,
  SeoValidationIndex,
} from "./seo.types";

export type SeoValidationInput = {
  /** null while the content has not been created yet. */
  contentId: string | null;
  contentType: SeoContentType;
  settings: SeoSettings;
  document: SeoDocument;
  index: SeoValidationIndex;
};

const STOP_WORDS = new Set(
  "the a an and or but of to in on for with is are was were be been it this that at by from as your you we our can will not have has more most all any how what when who why".split(
    " ",
  ),
);

export function validateSlug(slug: string): string | null {
  if (!slug) return "Add a web address (slug).";
  if (slug.length < SEO_SLUG_MIN || slug.length > SEO_SLUG_MAX)
    return `The web address must be ${SEO_SLUG_MIN} to ${SEO_SLUG_MAX} characters.`;
  if (!SEO_SLUG_PATTERN.test(slug))
    return "Use lower-case letters, numbers and single hyphens only.";
  if ((SEO_RESERVED_SLUGS as readonly string[]).includes(slug))
    return "This web address is reserved for another part of Yaarzo.";
  return null;
}

/** Every rule a revision must pass before it can be sent for review. Errors block; warnings inform. */
export function validateSeoContent(input: SeoValidationInput): SeoIssue[] {
  const { document, settings, index, contentId, contentType } = input;
  const issues: SeoIssue[] = [];
  const error = (code: string, field: string, message: string) =>
    issues.push({ code, severity: "error", field, message });
  const warn = (code: string, field: string, message: string) =>
    issues.push({ code, severity: "warning", field, message });
  const others = index.contents.filter((c) => c.id !== contentId && c.status !== "archived");
  const same = (a: string | null, b: string) =>
    a !== null && a.trim().toLowerCase() === b.trim().toLowerCase();

  // Address
  const slugProblem = validateSlug(settings.slug);
  if (slugProblem) error("slug_invalid", "slug", slugProblem);
  else if (index.contents.some((c) => c.id !== contentId && c.slug === settings.slug))
    error("slug_duplicate", "slug", "Another page already uses this web address.");

  // Language and country
  if (!SEO_LANGUAGES.some((l) => l.code === settings.languageCode))
    error("language_invalid", "language", "Choose one of the supported languages.");
  if (settings.countryCode && !SEO_COUNTRIES.some((c) => c.code === settings.countryCode))
    error("country_invalid", "country", "Choose one of the supported countries.");
  if (contentType === "landing_page" && !settings.countryCode)
    warn("country_missing", "country", "No country is set, so this page targets every country.");
  if (settings.categoryId) {
    const category = index.categories.find((k) => k.id === settings.categoryId);
    if (!category) error("category_missing", "category", "The chosen category no longer exists.");
    else if (!category.enabled)
      error("category_disabled", "category", "The chosen category is switched off.");
  }

  // Titles and descriptions
  if (!document.title) error("title_missing", "title", "Add a title.");
  else {
    if (document.title.length > SEO_LIMITS.titleMax)
      warn("title_long", "title", `The title is over ${SEO_LIMITS.titleMax} characters.`);
    if (others.some((c) => same(c.title, document.title)))
      error("title_duplicate", "title", "Another page already has this title.");
  }
  if (!document.h1) error("h1_missing", "h1", "Add the main heading (H1).");
  if (!document.seo.metaTitle) error("meta_title_missing", "metaTitle", "Add a search title.");
  else {
    if (document.seo.metaTitle.length > SEO_LIMITS.metaTitleMax)
      warn(
        "meta_title_long",
        "metaTitle",
        `The search title is over ${SEO_LIMITS.metaTitleMax} characters and may be cut off.`,
      );
    if (others.some((c) => same(c.metaTitle, document.seo.metaTitle)))
      error("meta_title_duplicate", "metaTitle", "Another page already uses this search title.");
  }
  if (!document.seo.metaDescription)
    error("meta_description_missing", "metaDescription", "Add a search description.");
  else if (document.seo.metaDescription.length > SEO_LIMITS.metaDescriptionMax)
    error(
      "meta_description_long",
      "metaDescription",
      `The search description is over ${SEO_LIMITS.metaDescriptionMax} characters.`,
    );
  else if (document.seo.metaDescription.length < SEO_LIMITS.metaDescriptionMin)
    warn(
      "meta_description_short",
      "metaDescription",
      `The search description is under ${SEO_LIMITS.metaDescriptionMin} characters.`,
    );
  if (document.seo.canonicalUrl) {
    let valid = false;
    try {
      const url = new URL(document.seo.canonicalUrl);
      valid = url.protocol === "https:" && !url.hash && !url.username && !url.password;
    } catch {
      valid = false;
    }
    if (!valid)
      error(
        "canonical_invalid",
        "canonicalUrl",
        "The canonical address must be a full https:// address without a # part.",
      );
  }

  // Publication details and structured data
  if (contentType === "blog_post") {
    if (!document.authorName)
      error("author_missing", "authorName", "Add the author name shown on the post.");
    if (!document.summary)
      error("summary_missing", "summary", "Add a summary; it is shown in the blog list.");
    if (!document.media.some((m) => m.role === "hero" || m.role === "og"))
      warn(
        "article_image_missing",
        "media",
        "Add a main or share image for richer search results.",
      );
  } else if (!document.summary)
    warn("summary_missing", "summary", "Add a short summary for related-page cards.");

  // Body and headings
  if (document.blocks.length === 0) error("body_empty", "blocks", "Add at least one section.");
  let previous = 1;
  document.blocks.forEach((block, i) => {
    const field = `blocks.${i}`;
    if (block.type === "heading") {
      if (!block.text) error("heading_empty", field, `Section ${i + 1}: the heading is empty.`);
      if (block.level > previous + 1)
        error(
          "heading_order",
          field,
          `Section ${i + 1}: an H${block.level} cannot follow an H${previous}. Use an H${previous + 1} first.`,
        );
      previous = block.level;
    }
    if (block.type === "paragraph" && !block.text)
      error("paragraph_empty", field, `Section ${i + 1}: the paragraph is empty.`);
    if (block.type === "quote" && !block.text)
      error("quote_empty", field, `Section ${i + 1}: the quote is empty.`);
    if (block.type === "list" && block.items.length === 0)
      error("list_empty", field, `Section ${i + 1}: the list has no items.`);
    if (block.type === "faq") {
      if (block.items.length === 0)
        error("faq_empty", field, `Section ${i + 1}: add at least one question.`);
      if (block.items.some((item) => !item.question || !item.answer))
        error("faq_incomplete", field, `Section ${i + 1}: every question needs an answer.`);
    }
    if (block.type === "image" && !index.media.some((m) => m.id === block.mediaId))
      error("image_missing", field, `Section ${i + 1}: the image is no longer in the library.`);
  });

  // Images and ALT text
  document.media.forEach((entry, i) => {
    const field = `media.${i}`;
    const media = index.media.find((m) => m.id === entry.mediaId);
    if (!media) return error("media_missing", field, "An image is no longer in the library.");
    if (media.status === "archived")
      return error("media_archived", field, "An archived image cannot be used.");
    if (!entry.decorative && (entry.altOverride || media.altText).trim().length < 3)
      error(
        "alt_missing",
        field,
        `The ${entry.role} image needs a description (ALT text), or mark it decorative.`,
      );
    return undefined;
  });

  // Links
  const byPath = new Map(index.contents.map((c) => [seoContentPath(c.contentType, c.slug), c]));
  const verified = SEO_VERIFIED_DESTINATIONS as readonly string[];
  for (const link of documentLinks(document)) {
    if (isInternalHref(link.href)) {
      const path = hrefPath(link.href);
      const target = byPath.get(path);
      if (!target) {
        if (!verified.includes(path))
          error(
            "link_broken",
            "blocks",
            `The link “${link.text}” points to ${path}, which does not exist.`,
          );
      } else if (target.id === contentId)
        error("link_self", "blocks", `The link “${link.text}” points to this same page.`);
      else {
        if (target.status !== "published")
          warn(
            "link_unpublished",
            "blocks",
            `The link “${link.text}” points to a page that is not published; it shows as plain text until it is.`,
          );
        if (
          link.text.trim().length < 3 ||
          (SEO_GENERIC_ANCHORS as readonly string[]).includes(link.text.trim().toLowerCase())
        )
          error("anchor_generic", "blocks", `Give the link “${link.text}” descriptive wording.`);
      }
    } else if (!isSafeExternalHref(link.href))
      error("link_unsafe", "blocks", `The link “${link.text}” must start with / or https://.`);
  }
  const related = document.relations.filter((r) => r.relationType === "related");
  for (const relation of related) {
    const target = index.contents.find((c) => c.id === relation.targetContentId);
    if (!target) error("relation_missing", "relations", "A related page no longer exists.");
    else if (target.id === contentId)
      error("relation_self", "relations", "A page cannot be related to itself.");
    else if (target.status !== "published")
      warn(
        "relation_unpublished",
        "relations",
        `Related page “${target.title ?? target.slug}” is not published and stays hidden until it is.`,
      );
  }
  const wanted = contentType === "landing_page" ? "blog_post" : "landing_page";
  if (
    !related.some(
      (r) => index.contents.find((c) => c.id === r.targetContentId)?.contentType === wanted,
    )
  )
    warn(
      "relation_recommended",
      "relations",
      contentType === "landing_page"
        ? "Add at least one related blog post; it is shown before the main button."
        : "Add at least one related landing page.",
    );

  // Main button: only destinations that are known to exist
  const { label, href } = document.primaryCta;
  if (Boolean(label) !== Boolean(href))
    error("cta_incomplete", "primaryCta", "The main button needs both wording and a destination.");
  else if (href) {
    const path = hrefPath(href);
    const target = byPath.get(path);
    if (!isInternalHref(href) || (!verified.includes(path) && !target))
      error(
        "cta_unverified",
        "primaryCta",
        "The main button must open an existing Yaarzo page. Destinations that have not been verified are not allowed.",
      );
    else if (target && target.status !== "published")
      warn("cta_unpublished", "primaryCta", "The main button opens a page that is not published.");
  } else if (contentType === "landing_page")
    warn("cta_missing", "primaryCta", "This landing page has no main button.");

  // Thin content and keyword stuffing
  const words = documentWords(document);
  if (document.blocks.length > 0 && words.length < SEO_LIMITS.thinContentWords)
    warn(
      "content_thin",
      "blocks",
      `The body has ${words.length} words; pages under ${SEO_LIMITS.thinContentWords} words tend to be too thin.`,
    );
  if (words.length >= 200) {
    const counts = new Map<string, number>();
    for (const raw of words) {
      const word = raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
      if (word.length < 4 || STOP_WORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    const [top, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    if (count / words.length > SEO_LIMITS.keywordDensity)
      warn(
        "keyword_stuffing",
        "blocks",
        `“${top}” makes up ${Math.round((count / words.length) * 100)}% of the text. Repeating a word this often reads as keyword stuffing.`,
      );
  }
  return issues;
}

export function hasBlockingIssues(issues: SeoIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}
