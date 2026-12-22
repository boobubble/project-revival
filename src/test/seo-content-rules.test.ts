import { describe, expect, it } from "vitest";
import { isSeoAdminSection, seoContentPath } from "@/lib/seo/seo.constants";
import {
  compareSeoDocuments,
  emptySeoDocument,
  normalizeSeoDocument,
  parseInline,
  stableStringify,
} from "@/lib/seo/seo.document";
import {
  checkUploadedImage,
  seoPublicMediaPath,
  seoPublicMediaUrl,
  sniffImage,
} from "@/lib/seo/seo.media";
import { buildSeoHead, buildSeoPage, buildSitemapXml } from "@/lib/seo/seo.metadata";
import { seoDocumentSchema, seoPublishInputSchema } from "@/lib/seo/seo.schemas";
import { hasBlockingIssues, validateSeoContent, validateSlug } from "@/lib/seo/seo.validation";
import type { SeoDocument, SeoPublicContent, SeoValidationIndex } from "@/lib/seo/seo.types";

const SELF = "11111111-1111-4111-8111-111111111111";
const POST = "22222222-2222-4222-8222-222222222222";
const DRAFT = "33333333-3333-4333-8333-333333333333";
const MEDIA = "44444444-4444-4444-8444-444444444444";
const index: SeoValidationIndex = {
  contents: [
    {
      id: POST,
      slug: "make-friends-online",
      contentType: "blog_post",
      status: "published",
      languageCode: "en",
      title: "How to make friends online",
      metaTitle: "Make friends online",
    },
    {
      id: DRAFT,
      slug: "unfinished-guide",
      contentType: "blog_post",
      status: "draft",
      languageCode: "en",
      title: "Unfinished guide",
      metaTitle: "Unfinished",
    },
  ],
  media: [{ id: MEDIA, altText: "", status: "staged", width: 1200, height: 630 }],
  categories: [],
};
const words = (count: number) => Array.from({ length: count }, (_, i) => `word${i}`).join(" ");
function valid(): SeoDocument {
  return {
    ...emptySeoDocument(),
    title: "Free chatrooms in India",
    h1: "Free online chatrooms in India",
    summary: "Meet people who share your interests.",
    seo: {
      metaTitle: "Free Chatrooms in India — Yaarzo",
      metaDescription:
        "Join free online chatrooms on Yaarzo and meet people from across India who share your interests.",
      canonicalUrl: "",
      noindex: false,
      ogTitle: "",
      ogDescription: "",
    },
    primaryCta: { label: "Open the chatrooms", href: "/chatroom" },
    blocks: [
      { id: "a", type: "heading", level: 2, text: "Why Yaarzo" },
      {
        id: "b",
        type: "paragraph",
        text: `${words(320)} Read [how to make friends online](/blog/make-friends-online).`,
      },
    ],
    relations: [{ targetContentId: POST, relationType: "related", anchorText: "", position: 0 }],
  };
}
const check = (
  document: SeoDocument,
  overrides: Partial<Parameters<typeof validateSeoContent>[0]> = {},
) =>
  validateSeoContent({
    contentId: SELF,
    contentType: "landing_page",
    settings: {
      slug: "free-chatrooms-india",
      languageCode: "en",
      countryCode: "IN",
      categoryId: null,
    },
    document: normalizeSeoDocument(document, index.contents, SELF),
    index,
    ...overrides,
  });
const codes = (document: SeoDocument, overrides = {}) =>
  check(document, overrides).map((issue) => issue.code);

describe("SEO content validation", () => {
  it("passes a complete landing page with no blocking problems", () => {
    expect(check(valid())).toEqual([]);
  });
  it("reports missing title, H1 and search details", () => {
    const found = codes({
      ...valid(),
      title: "",
      h1: "",
      seo: { ...valid().seo, metaTitle: "", metaDescription: "" },
    });
    expect(found).toEqual(
      expect.arrayContaining([
        "title_missing",
        "h1_missing",
        "meta_title_missing",
        "meta_description_missing",
      ]),
    );
  });
  it("reports duplicate titles and search titles used by another page", () => {
    const found = codes({
      ...valid(),
      title: "how to make friends ONLINE",
      seo: { ...valid().seo, metaTitle: "Make Friends Online" },
    });
    expect(found).toEqual(expect.arrayContaining(["title_duplicate", "meta_title_duplicate"]));
  });
  it("blocks an over-long search description and only warns about a long search title", () => {
    const issues = check({
      ...valid(),
      seo: { ...valid().seo, metaTitle: "x".repeat(61), metaDescription: "y".repeat(161) },
    });
    expect(issues.find((i) => i.code === "meta_description_long")?.severity).toBe("error");
    expect(issues.find((i) => i.code === "meta_title_long")?.severity).toBe("warning");
  });
  it("rejects invalid, reserved and duplicate slugs", () => {
    expect(validateSlug("Bad Slug")).toMatch(/lower-case/);
    expect(validateSlug("admin")).toMatch(/reserved/);
    expect(validateSlug("ab")).toMatch(/3 to 80/);
    expect(validateSlug("free-chatrooms-india")).toBeNull();
    expect(
      codes(valid(), {
        settings: {
          slug: "make-friends-online",
          languageCode: "en",
          countryCode: "IN",
          categoryId: null,
        },
      }),
    ).toContain("slug_duplicate");
  });
  it("rejects canonical addresses that are not full https addresses", () => {
    for (const canonicalUrl of [
      "http://yaarzo.com/x",
      "/relative",
      "https://yaarzo.com/x#part",
      "javascript:alert(1)",
    ])
      expect(codes({ ...valid(), seo: { ...valid().seo, canonicalUrl } })).toContain(
        "canonical_invalid",
      );
    expect(
      codes({
        ...valid(),
        seo: { ...valid().seo, canonicalUrl: "https://yaarzo.com/free-chatrooms-india" },
      }),
    ).not.toContain("canonical_invalid");
  });
  it("reports heading levels that skip a step", () => {
    const blocks = [
      ...valid().blocks,
      { id: "c", type: "heading" as const, level: 4 as const, text: "Too deep" },
    ];
    expect(codes({ ...valid(), blocks })).toContain("heading_order");
    expect(
      codes({
        ...valid(),
        blocks: [{ id: "c", type: "heading", level: 3, text: "Starts at H3" }, ...valid().blocks],
      }),
    ).toContain("heading_order");
  });
  it("requires a description for meaningful images and none for decorative ones", () => {
    const media = [
      { mediaId: MEDIA, role: "hero" as const, position: 0, altOverride: "", decorative: false },
    ];
    expect(codes({ ...valid(), media })).toContain("alt_missing");
    expect(
      codes({ ...valid(), media: [{ ...media[0]!, altOverride: "Friends chatting on a phone" }] }),
    ).not.toContain("alt_missing");
    expect(codes({ ...valid(), media: [{ ...media[0]!, decorative: true }] })).not.toContain(
      "alt_missing",
    );
  });
  it("reports broken links, links to unpublished pages and vague link wording", () => {
    const paragraph = (text: string) => ({
      ...valid(),
      blocks: [{ id: "b", type: "paragraph" as const, text: `${words(320)} ${text}` }],
    });
    expect(codes(paragraph("[a guide](/blog/does-not-exist)"))).toContain("link_broken");
    const unpublished = check(paragraph("[the unfinished guide](/blog/unfinished-guide)")).find(
      (i) => i.code === "link_unpublished",
    );
    expect(unpublished?.severity).toBe("warning");
    expect(codes(paragraph("[click here](/blog/make-friends-online)"))).toContain("anchor_generic");
    expect(codes(paragraph("[site](http://insecure.example)"))).toContain("link_unsafe");
    expect(codes(paragraph("[bad](javascript:alert(1))"))).toContain("link_unsafe");
  });
  it("only allows a main button that opens a page known to exist", () => {
    expect(
      codes({ ...valid(), primaryCta: { label: "Join the Delhi room", href: "/chatroom/delhi" } }),
    ).toContain("cta_unverified");
    expect(
      codes({ ...valid(), primaryCta: { label: "Go", href: "https://elsewhere.example" } }),
    ).toContain("cta_unverified");
    expect(codes({ ...valid(), primaryCta: { label: "Go", href: "" } })).toContain(
      "cta_incomplete",
    );
    expect(
      codes({ ...valid(), primaryCta: { label: "Read", href: "/blog/make-friends-online" } }),
    ).not.toContain("cta_unverified");
  });
  it("asks for related pages and flags thin or keyword-stuffed text", () => {
    expect(codes({ ...valid(), relations: [] })).toContain("relation_recommended");
    expect(
      codes({ ...valid(), blocks: [{ id: "b", type: "paragraph", text: "Too short." }] }),
    ).toContain("content_thin");
    const stuffed = `${Array.from({ length: 60 }, () => "chatroom").join(" ")} ${words(260)}`;
    expect(
      codes({ ...valid(), blocks: [{ id: "b", type: "paragraph", text: stuffed }] }),
    ).toContain("keyword_stuffing");
  });
  it("requires an author and summary for blog posts and a supported language and country", () => {
    const found = codes(
      { ...valid(), summary: "", authorName: "" },
      {
        contentType: "blog_post",
        settings: { slug: "a-post", languageCode: "fr", countryCode: "FR", categoryId: null },
      },
    );
    expect(found).toEqual(
      expect.arrayContaining([
        "author_missing",
        "summary_missing",
        "language_invalid",
        "country_invalid",
      ]),
    );
    expect(hasBlockingIssues(check(valid()))).toBe(false);
  });
});

describe("SEO document handling", () => {
  it("derives one tracked link per linked page and keeps the writer's related pages", () => {
    const document = normalizeSeoDocument(
      {
        ...valid(),
        blocks: [
          {
            id: "b",
            type: "paragraph",
            text: "[friends guide](/blog/make-friends-online) and again [friends guide](/blog/make-friends-online/) and [here](/blog/unfinished-guide)",
          },
        ],
      },
      index.contents,
      SELF,
    );
    expect(document.relations).toEqual([
      { targetContentId: POST, relationType: "related", anchorText: "", position: 0 },
      {
        targetContentId: POST,
        relationType: "contextual",
        anchorText: "friends guide",
        position: 1,
      },
    ]);
  });
  it("adds an image association for every image section and drops it with the section", () => {
    const withImage = normalizeSeoDocument(
      { ...valid(), blocks: [{ id: "i", type: "image", mediaId: MEDIA, caption: "" }] },
      index.contents,
      SELF,
    );
    expect(withImage.media).toEqual([
      { mediaId: MEDIA, role: "body", position: 0, altOverride: "", decorative: false },
    ]);
    expect(normalizeSeoDocument({ ...withImage, blocks: [] }, index.contents, SELF).media).toEqual(
      [],
    );
  });
  it("is stable: normalising twice gives the same stored document", () => {
    const once = normalizeSeoDocument(valid(), index.contents, SELF);
    expect(stableStringify(normalizeSeoDocument(once, index.contents, SELF))).toBe(
      stableStringify(once),
    );
    expect(seoDocumentSchema.safeParse(once).success).toBe(true);
  });
  it("never treats writer text as markup", () => {
    expect(parseInline("<script>alert(1)</script> **bold** [x](/y)")).toEqual([
      { kind: "text", text: "<script>alert(1)</script> " },
      { kind: "strong", text: "bold" },
      { kind: "text", text: " " },
      { kind: "link", text: "x", href: "/y" },
    ]);
  });
  it("lists what changed between two revisions", () => {
    const changes = compareSeoDocuments(valid(), { ...valid(), title: "New title" });
    expect(changes).toEqual([
      { field: "Title", before: "Free chatrooms in India", after: "New title" },
    ]);
    expect(compareSeoDocuments(valid(), valid())).toEqual([]);
  });
  it("rejects unknown fields, including a browser-supplied approval flag", () => {
    const base = { contentId: SELF, revisionId: POST, checksum: "a".repeat(64), meaningful: true };
    expect(seoPublishInputSchema.safeParse(base).success).toBe(true);
    expect(seoPublishInputSchema.safeParse({ ...base, approved: true }).success).toBe(false);
    expect(seoPublishInputSchema.safeParse({ ...base, checksum: "short" }).success).toBe(false);
    expect(seoDocumentSchema.safeParse({ ...valid(), html: "<p>x</p>" }).success).toBe(false);
  });
  it("routes only the SEO sections to the SEO workspace", () => {
    for (const section of [
      "seo",
      "landing-pages",
      "blog",
      "categories",
      "sitemap",
      "seo-media",
      "seo-approvals",
      "seo-reviews",
    ])
      expect(isSeoAdminSection(section)).toBe(true);
    for (const section of [
      "badges",
      "plans",
      "filters",
      "stickers",
      "branding",
      "rewards",
      "users",
    ])
      expect(isSeoAdminSection(section)).toBe(false);
  });
});

describe("SEO image checks", () => {
  const png = (width: number, height: number) => {
    const bytes = new Uint8Array(32);
    bytes.set([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
    ]);
    new DataView(bytes.buffer).setUint32(16, width);
    new DataView(bytes.buffer).setUint32(20, height);
    return bytes;
  };
  const text = (value: string) => new TextEncoder().encode(value);
  it("reads type and size from the file's own bytes", () => {
    expect(sniffImage(png(640, 480))).toEqual({
      mime: "image/png",
      extension: "png",
      width: 640,
      height: 480,
    });
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xe0,
      0x02, 0x80, 0x03, 0x01, 0x22, 0x00,
    ]);
    expect(sniffImage(jpeg)).toMatchObject({ mime: "image/jpeg", width: 640, height: 480 });
    const webp = new Uint8Array(32);
    webp.set(text("RIFF"), 0);
    webp.set(text("WEBP"), 8);
    webp.set(text("VP8X"), 12);
    webp.set([0x7f, 0x02, 0x00, 0xdf, 0x01, 0x00], 24);
    expect(sniffImage(webp)).toMatchObject({ mime: "image/webp", width: 640, height: 480 });
  });
  it("rejects SVG, renamed files, empty files and absurd dimensions", () => {
    expect(
      sniffImage(text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),
    ).toBeNull();
    expect(sniffImage(text("GIF89a not accepted"))).toBeNull();
    expect(sniffImage(png(0, 10))).toBeNull();
    expect(sniffImage(png(20000, 10))).toBeNull();
    expect(checkUploadedImage(new Uint8Array(0), "original")).toEqual({
      ok: false,
      error: "The original file is empty.",
    });
    expect(checkUploadedImage(text("<svg/>"), "original").ok).toBe(false);
  });
  it("only maps optimized copies to and from the public image address", () => {
    const id = "55555555-5555-4555-8555-555555555555";
    expect(seoPublicMediaUrl(`media/${id}/image.webp`, "/api/public/seo-media")).toBe(
      `/api/public/seo-media/${id}/image.webp`,
    );
    expect(seoPublicMediaUrl(`media/${id}/original.jpg`, "/api/public/seo-media")).toBeNull();
    expect(seoPublicMediaPath(`${id}/image.avif`)).toEqual({
      path: `media/${id}/image.avif`,
      type: "image/avif",
    });
    for (const attempt of [
      `${id}/original.jpg`,
      `../${id}/image.webp`,
      `${id}/../../secret`,
      "image.webp",
      `${id}/image.webp/extra`,
    ])
      expect(seoPublicMediaPath(attempt)).toBeNull();
  });
});

describe("SEO head tags and sitemap", () => {
  const content = (overrides: Partial<SeoPublicContent> = {}): SeoPublicContent => ({
    id: POST,
    contentType: "blog_post",
    slug: "make-friends-online",
    languageCode: "en",
    countryCode: "IN",
    originalPublishedAt: "2026-12-01T10:00:00+00:00",
    lastMeaningfulUpdateAt: "2026-12-10T10:00:00+00:00",
    category: null,
    document: {
      ...valid(),
      authorName: "Yaarzo Team",
      blocks: [
        { id: "f", type: "faq", items: [{ question: "Is it free?", answer: "Yes </script>" }] },
      ],
    },
    media: [
      {
        id: MEDIA,
        role: "hero",
        position: 0,
        decorative: false,
        alt: "Friends chatting",
        webpPath: `media/${MEDIA}/image.webp`,
        avifPath: null,
        width: 1200,
        height: 630,
        caption: "",
        attribution: "",
      },
    ],
    links: [],
    ...overrides,
  });
  const find = (head: ReturnType<typeof buildSeoHead>, key: string) =>
    head.meta.find((m) => m["name"] === key || m["property"] === key)?.["content"];
  it("renders title, description, canonical, share tags and indexable robots", () => {
    const head = buildSeoHead(buildSeoPage(content(), "https://yaarzo.example"));
    expect(head.meta[0]).toEqual({ title: "Free Chatrooms in India — Yaarzo" });
    expect(find(head, "description")).toMatch(/^Join free online chatrooms/);
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://yaarzo.example/blog/make-friends-online" },
    ]);
    expect(find(head, "og:url")).toBe("https://yaarzo.example/blog/make-friends-online");
    expect(find(head, "og:type")).toBe("article");
    expect(find(head, "og:image")).toBe(
      `https://yaarzo.example/api/public/seo-media/${MEDIA}/image.webp`,
    );
    expect(find(head, "twitter:card")).toBe("summary_large_image");
    expect(find(head, "robots")).toMatch(/^index, follow/);
  });
  it("uses an explicit canonical address and marks noindex pages", () => {
    const base = content();
    const head = buildSeoHead(
      buildSeoPage(
        {
          ...base,
          document: {
            ...base.document,
            seo: {
              ...base.document.seo,
              canonicalUrl: "https://yaarzo.com/original",
              noindex: true,
            },
          },
        },
        "https://preview.example",
      ),
    );
    expect(head.links[0]?.["href"]).toBe("https://yaarzo.com/original");
    expect(find(head, "robots")).toBe("noindex, follow");
  });
  it("emits accurate structured data that cannot break out of its script tag", () => {
    const head = buildSeoHead(buildSeoPage(content(), "https://yaarzo.example"));
    const types = head.scripts.map((script) => JSON.parse(script.children)["@type"]);
    expect(types).toEqual(["BlogPosting", "BreadcrumbList", "FAQPage"]);
    const article = JSON.parse(head.scripts[0]?.children ?? "{}");
    expect(article).toMatchObject({
      headline: "Free chatrooms in India",
      datePublished: "2026-12-01T10:00:00+00:00",
      dateModified: "2026-12-10T10:00:00+00:00",
      author: { "@type": "Person", name: "Yaarzo Team" },
    });
    expect(head.scripts.every((script) => !script.children.includes("</script>"))).toBe(true);
    const landing = buildSeoHead(
      buildSeoPage(
        content({ contentType: "landing_page", slug: "free-chatrooms-india" }),
        "https://yaarzo.example",
      ),
    );
    expect(JSON.parse(landing.scripts[0]?.children ?? "{}")["@type"]).toBe("WebPage");
    expect(landing.links[0]?.["href"]).toBe("https://yaarzo.example/free-chatrooms-india");
    expect(seoContentPath("landing_page", "x")).toBe("/x");
  });
  it("builds a sitemap with real dates only", () => {
    const xml = buildSitemapXml("https://yaarzo.example", [
      { path: "/", lastModified: null },
      { path: "/blog/make-friends-online", lastModified: "2026-12-10T10:00:00+00:00" },
      { path: "/a&b", lastModified: "not a date" },
    ]);
    expect(xml).toContain("<url><loc>https://yaarzo.example/</loc></url>");
    expect(xml).toContain(
      "<loc>https://yaarzo.example/blog/make-friends-online</loc><lastmod>2026-12-10T10:00:00.000Z</lastmod>",
    );
    expect(xml).toContain("<loc>https://yaarzo.example/a&amp;b</loc></url>");
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
  });
});
