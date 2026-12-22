import type { z } from "zod";
import type {
  seoBlockSchema,
  seoCategorySchema,
  seoContentDetailSchema,
  seoContentRowSchema,
  seoDashboardSchema,
  seoDocumentSchema,
  seoMediaLinkSchema,
  seoMediaRowSchema,
  seoPublicContentSchema,
  seoPublicLinkSchema,
  seoPublicListSchema,
  seoPublicMediaSchema,
  seoQueueSchema,
  seoRelationSchema,
  seoRevisionSchema,
  seoValidationContextSchema,
} from "./seo.schemas";
import type {
  SEO_CONTENT_TYPES,
  SEO_DECISIONS,
  SEO_MEDIA_ROLES,
  SEO_STATUSES,
} from "./seo.constants";

export type SeoContentType = (typeof SEO_CONTENT_TYPES)[number];
export type SeoStatus = (typeof SEO_STATUSES)[number];
export type SeoDecision = (typeof SEO_DECISIONS)[number];
export type SeoMediaRole = (typeof SEO_MEDIA_ROLES)[number];
export type SeoDocument = z.infer<typeof seoDocumentSchema>;
export type SeoBlock = z.infer<typeof seoBlockSchema>;
export type SeoMediaLink = z.infer<typeof seoMediaLinkSchema>;
export type SeoRelation = z.infer<typeof seoRelationSchema>;
export type SeoContentRow = z.infer<typeof seoContentRowSchema>;
export type SeoContentDetail = z.infer<typeof seoContentDetailSchema>;
export type SeoRevision = z.infer<typeof seoRevisionSchema>;
export type SeoQueueItem = z.infer<typeof seoQueueSchema>[number];
export type SeoDashboardCounts = z.infer<typeof seoDashboardSchema>;
export type SeoValidationIndex = z.infer<typeof seoValidationContextSchema>;
export type SeoMediaRow = z.infer<typeof seoMediaRowSchema>;
export type SeoCategory = z.infer<typeof seoCategorySchema>;
/** Published record with its document already validated on the server. */
export type SeoPublicContent = Omit<z.infer<typeof seoPublicContentSchema>, "document"> & {
  document: SeoDocument;
};
export type SeoPublicMedia = z.infer<typeof seoPublicMediaSchema>;
export type SeoPublicLink = z.infer<typeof seoPublicLinkSchema>;
export type SeoPublicList = z.infer<typeof seoPublicListSchema>;

/** A media row plus an address the current viewer may load it from. */
export type SeoMediaPreview = SeoMediaRow & { previewUrl: string | null };

export type SeoIssue = {
  code: string;
  severity: "error" | "warning";
  message: string;
  field: string;
};

export type SeoSettings = {
  slug: string;
  languageCode: string;
  countryCode: string | null;
  categoryId: string | null;
};

/** Image as the page renderer needs it, independent of where the file is served from. */
export type SeoRenderMedia = {
  id: string;
  role: SeoMediaRole;
  position: number;
  decorative: boolean;
  alt: string;
  src: string;
  avifSrc: string | null;
  width: number;
  height: number;
  caption: string;
  attribution: string;
};
export type SeoRenderLink = {
  id: string;
  slug: string;
  contentType: SeoContentType;
  title: string;
  summary: string;
  relationType: "related" | "contextual";
};

export type SeoResult<T> =
  { ok: true; data: T } | { ok: false; error: string; issues?: SeoIssue[] };
