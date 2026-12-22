import { SEO_DOCUMENT_VERSION } from "./seo.schemas";
import { SEO_GENERIC_ANCHORS, seoContentPath } from "./seo.constants";
import type { SeoBlock, SeoContentType, SeoDocument, SeoRelation } from "./seo.types";

export function emptySeoDocument(): SeoDocument {
  return {
    version: SEO_DOCUMENT_VERSION,
    title: "",
    h1: "",
    summary: "",
    authorName: "",
    seo: {
      metaTitle: "",
      metaDescription: "",
      canonicalUrl: "",
      noindex: false,
      ogTitle: "",
      ogDescription: "",
    },
    primaryCta: { label: "", href: "" },
    blocks: [],
    media: [],
    relations: [],
  };
}

export type InlinePart =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "em"; text: string }
  | { kind: "link"; text: string; href: string };

const INLINE =
  /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)|\*\*([^*\n]{1,500})\*\*|\*([^*\n]{1,500})\*/g;

/** Splits writer text into plain text, bold, italic and links. Nothing here is ever rendered as HTML. */
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ kind: "text", text: text.slice(last, index) });
    if (match[1] !== undefined && match[2] !== undefined)
      parts.push({ kind: "link", text: match[1], href: match[2] });
    else if (match[3] !== undefined) parts.push({ kind: "strong", text: match[3] });
    else if (match[4] !== undefined) parts.push({ kind: "em", text: match[4] });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

export type InlineLink = { text: string; href: string };
export function blockTexts(block: SeoBlock): string[] {
  switch (block.type) {
    case "heading":
    case "paragraph":
      return [block.text];
    case "quote":
      return [block.text, block.cite];
    case "list":
      return block.items;
    case "faq":
      return block.items.flatMap((item) => [item.question, item.answer]);
    case "image":
      return [block.caption];
  }
}
export function documentLinks(document: SeoDocument): InlineLink[] {
  return document.blocks
    .flatMap(blockTexts)
    .flatMap(parseInline)
    .flatMap((part) => (part.kind === "link" ? [{ text: part.text, href: part.href }] : []));
}

/** Plain words of the body, with link and emphasis markers removed. */
export function documentWords(document: SeoDocument): string[] {
  return document.blocks
    .flatMap(blockTexts)
    .flatMap(parseInline)
    .map((part) => part.text)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean);
}

export function isInternalHref(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}
export function isSafeExternalHref(href: string): boolean {
  if (!href.startsWith("https://")) return false;
  try {
    return new URL(href).protocol === "https:";
  } catch {
    return false;
  }
}
/** Path without query, fragment or trailing slash, for matching against CMS content. */
export function hrefPath(href: string): string {
  const path = href.split(/[?#]/)[0] ?? "";
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

type Target = { id: string; slug: string; contentType: SeoContentType };

/**
 * Brings a document into its stored form: trimmed text, an image association for every image block
 * and one "contextual" relation per in-text link to CMS content. Related links chosen by the writer
 * are kept; contextual ones are always derived from the body so the two can never drift apart.
 */
export function normalizeSeoDocument(
  document: SeoDocument,
  targets: Target[],
  selfId: string | null,
): SeoDocument {
  const byPath = new Map(targets.map((t) => [seoContentPath(t.contentType, t.slug), t]));
  const trim = (value: string) => value.trim();
  const blocks: SeoBlock[] = document.blocks.map((block) => {
    switch (block.type) {
      case "heading":
      case "paragraph":
        return { ...block, text: trim(block.text) };
      case "quote":
        return { ...block, text: trim(block.text), cite: trim(block.cite) };
      case "list":
        return { ...block, items: block.items.map(trim).filter(Boolean) };
      case "faq":
        return {
          ...block,
          items: block.items
            .map((item) => ({ question: trim(item.question), answer: trim(item.answer) }))
            .filter((item) => item.question || item.answer),
        };
      case "image":
        return { ...block, caption: trim(block.caption) };
    }
  });

  const seenMedia = new Set<string>();
  const media = document.media
    .filter((entry) => {
      const key = `${entry.mediaId}:${entry.role}`;
      if (seenMedia.has(key)) return false;
      seenMedia.add(key);
      return true;
    })
    .map((entry) => ({
      ...entry,
      altOverride: entry.decorative ? "" : trim(entry.altOverride),
    }));
  for (const block of blocks) {
    if (block.type !== "image") continue;
    if (!media.some((entry) => entry.mediaId === block.mediaId && entry.role === "body"))
      media.push({
        mediaId: block.mediaId,
        role: "body",
        position: 0,
        altOverride: "",
        decorative: false,
      });
  }
  const bodyIds = new Set(blocks.flatMap((b) => (b.type === "image" ? [b.mediaId] : [])));
  const keptMedia = media
    .filter((entry) => entry.role !== "body" || bodyIds.has(entry.mediaId))
    .map((entry, position) => ({ ...entry, position }));

  const related: SeoRelation[] = [];
  for (const relation of document.relations) {
    if (relation.relationType !== "related") continue;
    if (relation.targetContentId === selfId) continue;
    if (related.some((r) => r.targetContentId === relation.targetContentId)) continue;
    related.push({ ...relation, anchorText: trim(relation.anchorText) });
  }
  const contextual: SeoRelation[] = [];
  const normalized = { ...document, blocks };
  for (const link of documentLinks(normalized)) {
    if (!isInternalHref(link.href)) continue;
    const target = byPath.get(hrefPath(link.href));
    if (!target || target.id === selfId) continue;
    if (contextual.some((r) => r.targetContentId === target.id)) continue;
    // Vague wording is reported by validation; it is never stored as a tracked link.
    const anchor = trim(link.text);
    if (
      anchor.length < 3 ||
      (SEO_GENERIC_ANCHORS as readonly string[]).includes(anchor.toLowerCase())
    )
      continue;
    contextual.push({
      targetContentId: target.id,
      relationType: "contextual",
      anchorText: trim(link.text),
      position: 0,
    });
  }
  const relations = [...related, ...contextual].map((r, position) => ({ ...r, position }));

  return {
    version: SEO_DOCUMENT_VERSION,
    title: trim(document.title),
    h1: trim(document.h1),
    summary: trim(document.summary),
    authorName: trim(document.authorName),
    seo: {
      metaTitle: trim(document.seo.metaTitle),
      metaDescription: trim(document.seo.metaDescription),
      canonicalUrl: trim(document.seo.canonicalUrl),
      noindex: document.seo.noindex,
      ogTitle: trim(document.seo.ogTitle),
      ogDescription: trim(document.seo.ogDescription),
    },
    primaryCta: { label: trim(document.primaryCta.label), href: trim(document.primaryCta.href) },
    blocks,
    media: keptMedia,
    relations,
  };
}

export type DocumentChange = { field: string; before: string; after: string };
function blockSummary(block: SeoBlock): string {
  switch (block.type) {
    case "heading":
      return `H${block.level}: ${block.text}`;
    case "paragraph":
      return block.text;
    case "quote":
      return `Quote: ${block.text}${block.cite ? ` — ${block.cite}` : ""}`;
    case "list":
      return `${block.ordered ? "Numbered list" : "List"}: ${block.items.join(" · ")}`;
    case "faq":
      return `FAQ: ${block.items.map((i) => `${i.question} → ${i.answer}`).join(" · ")}`;
    case "image":
      return `Image ${block.mediaId.slice(0, 8)}${block.caption ? `: ${block.caption}` : ""}`;
  }
}

/** Field-by-field differences between two revisions, in reading order. */
export function compareSeoDocuments(
  before: SeoDocument | null,
  after: SeoDocument,
): DocumentChange[] {
  const base = before ?? emptySeoDocument();
  const changes: DocumentChange[] = [];
  const add = (field: string, a: string, b: string) => {
    if (a !== b) changes.push({ field, before: a, after: b });
  };
  add("Title", base.title, after.title);
  add("Main heading (H1)", base.h1, after.h1);
  add("Summary", base.summary, after.summary);
  add("Author", base.authorName, after.authorName);
  add("Search title", base.seo.metaTitle, after.seo.metaTitle);
  add("Search description", base.seo.metaDescription, after.seo.metaDescription);
  add("Canonical address", base.seo.canonicalUrl, after.seo.canonicalUrl);
  add("Hidden from search", String(base.seo.noindex), String(after.seo.noindex));
  add("Share title", base.seo.ogTitle, after.seo.ogTitle);
  add("Share description", base.seo.ogDescription, after.seo.ogDescription);
  add(
    "Main button",
    `${base.primaryCta.label} ${base.primaryCta.href}`.trim(),
    `${after.primaryCta.label} ${after.primaryCta.href}`.trim(),
  );
  const length = Math.max(base.blocks.length, after.blocks.length);
  for (let i = 0; i < length; i += 1) {
    const a = base.blocks[i];
    const b = after.blocks[i];
    add(`Section ${i + 1}`, a ? blockSummary(a) : "", b ? blockSummary(b) : "");
  }
  const mediaKey = (d: SeoDocument) =>
    d.media
      .map(
        (m) =>
          `${m.role}:${m.mediaId.slice(0, 8)}${m.decorative ? " (decorative)" : ""}${m.altOverride ? ` “${m.altOverride}”` : ""}`,
      )
      .join(", ");
  add("Images", mediaKey(base), mediaKey(after));
  const relationKey = (d: SeoDocument) =>
    d.relations
      .map(
        (r) =>
          `${r.relationType}:${r.targetContentId.slice(0, 8)}${r.anchorText ? ` “${r.anchorText}”` : ""}`,
      )
      .join(", ");
  add("Links to other pages", relationKey(base), relationKey(after));
  return changes;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function newBlockId(): string {
  return `b${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

/** JSON with object keys in a fixed order, so two equal documents always compare equal. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
