import { z } from "zod";
import {
  SEO_CONTENT_TYPES,
  SEO_DECISIONS,
  SEO_MEDIA_ROLES,
  SEO_MEDIA_STATUSES,
  SEO_RELATION_TYPES,
  SEO_STATUSES,
} from "./seo.constants";

// ---- Versioned block document (stored as the revision snapshot) -------------------------------
const blockId = z.string().min(1).max(40);
export const seoBlockSchema = z.discriminatedUnion("type", [
  z
    .object({
      id: blockId,
      type: z.literal("heading"),
      level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      text: z.string().max(200),
    })
    .strict(),
  z.object({ id: blockId, type: z.literal("paragraph"), text: z.string().max(6000) }).strict(),
  z
    .object({
      id: blockId,
      type: z.literal("list"),
      ordered: z.boolean(),
      items: z.array(z.string().max(1000)).max(60),
    })
    .strict(),
  z
    .object({
      id: blockId,
      type: z.literal("quote"),
      text: z.string().max(2000),
      cite: z.string().max(200),
    })
    .strict(),
  z
    .object({
      id: blockId,
      type: z.literal("image"),
      mediaId: z.string().uuid(),
      caption: z.string().max(500),
    })
    .strict(),
  z
    .object({
      id: blockId,
      type: z.literal("faq"),
      items: z
        .array(z.object({ question: z.string().max(300), answer: z.string().max(3000) }).strict())
        .max(40),
    })
    .strict(),
]);

export const seoMediaLinkSchema = z
  .object({
    mediaId: z.string().uuid(),
    role: z.enum(SEO_MEDIA_ROLES),
    position: z.number().int().min(0).max(1000),
    altOverride: z.string().max(300),
    decorative: z.boolean(),
  })
  .strict();

export const seoRelationSchema = z
  .object({
    targetContentId: z.string().uuid(),
    relationType: z.enum(SEO_RELATION_TYPES),
    anchorText: z.string().max(200),
    position: z.number().int().min(0).max(1000),
  })
  .strict();

export const SEO_DOCUMENT_VERSION = 1;
export const seoDocumentSchema = z
  .object({
    version: z.literal(SEO_DOCUMENT_VERSION),
    title: z.string().max(200),
    h1: z.string().max(200),
    summary: z.string().max(500),
    authorName: z.string().max(120),
    seo: z
      .object({
        metaTitle: z.string().max(200),
        metaDescription: z.string().max(500),
        canonicalUrl: z.string().max(500),
        noindex: z.boolean(),
        ogTitle: z.string().max(200),
        ogDescription: z.string().max(500),
      })
      .strict(),
    primaryCta: z.object({ label: z.string().max(80), href: z.string().max(300) }).strict(),
    blocks: z.array(seoBlockSchema).max(200),
    media: z.array(seoMediaLinkSchema).max(80),
    relations: z.array(seoRelationSchema).max(80),
  })
  .strict();

// ---- Admin inputs -----------------------------------------------------------------------------
const slugInput = z.string().trim().min(1).max(120);
const languageInput = z.string().trim().min(2).max(12);
const countryInput = z.string().trim().length(2).nullable();
const id = z.string().uuid();

export const seoCreateInputSchema = z
  .object({
    contentType: z.enum(SEO_CONTENT_TYPES),
    slug: slugInput,
    languageCode: languageInput,
    countryCode: countryInput,
    categoryId: id.nullable(),
    document: seoDocumentSchema,
    changeSummary: z.string().trim().max(500),
  })
  .strict();
export const seoSaveInputSchema = z
  .object({
    contentId: id,
    expectedRevisionNumber: z.number().int().positive(),
    document: seoDocumentSchema,
    changeSummary: z.string().trim().max(500),
  })
  .strict();
export const seoSettingsInputSchema = z
  .object({
    contentId: id,
    slug: slugInput,
    languageCode: languageInput,
    countryCode: countryInput,
    categoryId: id.nullable(),
  })
  .strict();
export const seoRevisionRefSchema = z.object({ contentId: id, revisionId: id }).strict();
export const seoDecisionInputSchema = z
  .object({
    contentId: id,
    revisionId: id,
    decision: z.enum(SEO_DECISIONS),
    notes: z.string().trim().max(2000),
  })
  .strict();
// Deliberately has no "approved" field: approval is read from the database, never from the browser.
export const seoPublishInputSchema = z
  .object({
    contentId: id,
    revisionId: id,
    checksum: z.string().regex(/^[0-9a-f]{64}$/),
    meaningful: z.boolean(),
  })
  .strict();
export const seoUnpublishInputSchema = z
  .object({
    contentId: id,
    action: z.enum(["unpublish", "archive"]),
    reason: z.string().trim().max(500),
  })
  .strict();
export const seoRollbackInputSchema = z
  .object({ contentId: id, revisionId: id, expectedRevisionNumber: z.number().int().positive() })
  .strict();
export const seoReviewInputSchema = z
  .object({ contentId: id, nextReviewAt: z.string().datetime({ offset: true }).nullable() })
  .strict();
export const seoListInputSchema = z
  .object({
    contentType: z.enum(SEO_CONTENT_TYPES).nullable(),
    status: z.enum(SEO_STATUSES).nullable(),
    search: z.string().trim().max(100),
    languageCode: languageInput.nullable(),
    countryCode: countryInput,
    page: z.number().int().min(0).max(10000),
  })
  .strict();
export const seoScheduleInputSchema = z
  .object({
    contentType: z.enum(SEO_CONTENT_TYPES).nullable(),
    countryCode: countryInput,
    languageCode: languageInput.nullable(),
    before: z.string().datetime({ offset: true }).nullable(),
  })
  .strict();
export const seoMediaListInputSchema = z
  .object({
    search: z.string().trim().max(100),
    status: z.enum(SEO_MEDIA_STATUSES).nullable(),
    page: z.number().int().min(0).max(10000),
  })
  .strict();
export const seoMediaUpdateInputSchema = z
  .object({
    id,
    altText: z.string().trim().max(300),
    caption: z.string().trim().max(500),
    attribution: z.string().trim().max(300),
  })
  .strict();
export const seoMediaArchiveInputSchema = z.object({ id, archived: z.boolean() }).strict();
export const seoCategoryInputSchema = z
  .object({
    id: id.nullable(),
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500),
    parentId: id.nullable(),
    enabled: z.boolean(),
  })
  .strict();
export const seoIdSchema = z.object({ id }).strict();

// ---- Database results (validated before use; never cast) ---------------------------------------
const stamp = z.string();
const contentRecord = z.object({
  id,
  contentType: z.enum(SEO_CONTENT_TYPES),
  slug: z.string(),
  status: z.enum(SEO_STATUSES),
  categoryId: id.nullable(),
  languageCode: z.string(),
  countryCode: z.string().nullable(),
  publishedRevisionId: id.nullable(),
  reviewRevisionId: id.nullable(),
  originalPublishedAt: stamp.nullable(),
  lastMeaningfulUpdateAt: stamp.nullable(),
  nextReviewAt: stamp.nullable(),
  lastReviewedAt: stamp.nullable(),
  createdAt: stamp,
  updatedAt: stamp,
});
export const seoContentRecordSchema = contentRecord;
export const seoContentRowSchema = contentRecord.extend({
  title: z.string().nullable(),
  noindex: z.boolean(),
  latestRevisionId: id,
  latestRevisionNumber: z.number().int(),
  reviewDecision: z.enum(SEO_DECISIONS).nullable(),
  categoryName: z.string().nullable(),
});
const revisionMeta = z.object({
  id,
  contentId: id,
  revisionNumber: z.number().int(),
  checksum: z.string(),
  changeSummary: z.string(),
  createdBy: id,
  createdByName: z.string().nullable(),
  createdAt: stamp,
});
export const seoRevisionSchema = revisionMeta.extend({ snapshot: z.unknown() });
export const seoContentDetailSchema = z.object({
  content: seoContentRowSchema,
  latest: seoRevisionSchema,
  revisions: z.array(
    revisionMeta.extend({
      decision: z.enum(SEO_DECISIONS).nullable(),
      isPublished: z.boolean().nullable(),
      inReview: z.boolean().nullable(),
    }),
  ),
  approvals: z.array(
    z.object({
      id,
      revisionId: id,
      revisionNumber: z.number().int(),
      decision: z.enum(SEO_DECISIONS),
      approverId: id,
      approverName: z.string().nullable(),
      notes: z.string(),
      createdAt: stamp,
    }),
  ),
  history: z.array(
    z.object({
      id,
      revisionId: id,
      revisionNumber: z.number().int(),
      action: z.enum(["publish", "unpublish", "archive", "restore", "rollback"]),
      actorId: id,
      actorName: z.string().nullable(),
      previousStatus: z.enum(SEO_STATUSES),
      newStatus: z.enum(SEO_STATUSES),
      details: z.record(z.string(), z.unknown()),
      createdAt: stamp,
    }),
  ),
});
export const seoListResultSchema = z.object({
  rows: z.array(seoContentRowSchema),
  hasMore: z.boolean(),
});
export const seoWriteResultSchema = z.object({
  contentId: id,
  revisionId: id,
  revisionNumber: z.number().int(),
  checksum: z.string(),
});
export const seoQueueSchema = z.array(
  z.object({
    content: seoContentRowSchema,
    revision: seoRevisionSchema,
    baseline: seoRevisionSchema.nullable(),
    decision: z.enum(SEO_DECISIONS).nullable(),
  }),
);
export const seoDashboardSchema = z.object({
  landingPages: z.number(),
  blogPosts: z.number(),
  draft: z.number(),
  inReview: z.number(),
  published: z.number(),
  archived: z.number(),
  pendingApprovals: z.number(),
  upcomingReviews: z.number(),
  mediaTotal: z.number(),
  mediaUnused: z.number(),
});
export const seoLatestDocumentsSchema = z.array(
  z.object({ content: contentRecord, snapshot: z.unknown() }),
);
export const seoValidationContextSchema = z.object({
  contents: z.array(
    z.object({
      id,
      slug: z.string(),
      contentType: z.enum(SEO_CONTENT_TYPES),
      status: z.enum(SEO_STATUSES),
      languageCode: z.string(),
      title: z.string().nullable(),
      metaTitle: z.string().nullable(),
    }),
  ),
  media: z.array(
    z.object({
      id,
      altText: z.string(),
      status: z.enum(SEO_MEDIA_STATUSES),
      width: z.number(),
      height: z.number(),
    }),
  ),
  categories: z.array(z.object({ id, enabled: z.boolean() })),
});
export const seoMediaRowSchema = z.object({
  id,
  originalPath: z.string(),
  webpPath: z.string(),
  avifPath: z.string().nullable(),
  mimeType: z.string(),
  fileSizeBytes: z.number(),
  width: z.number(),
  height: z.number(),
  altText: z.string(),
  caption: z.string(),
  attribution: z.string(),
  status: z.enum(SEO_MEDIA_STATUSES),
  createdAt: stamp,
  usageCount: z.number(),
});
export const seoMediaListSchema = z.object({
  rows: z.array(seoMediaRowSchema),
  hasMore: z.boolean(),
});
export const seoCategorySchema = z.object({
  id,
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  parentId: id.nullable(),
  enabled: z.boolean(),
  updatedAt: stamp,
  contentCount: z.number(),
});
export const seoPublishCheckSchema = z.object({
  media: z.array(
    z.object({
      id,
      status: z.enum(SEO_MEDIA_STATUSES),
      originalPath: z.string(),
      webpPath: z.string(),
      avifPath: z.string().nullable(),
    }),
  ),
});
export const seoUnpublishResultSchema = z.object({
  status: z.enum(SEO_STATUSES),
  demotedMedia: z.array(z.object({ id, webpPath: z.string(), avifPath: z.string().nullable() })),
});

// ---- Public results ----------------------------------------------------------------------------
const publicCategory = z.object({ name: z.string(), slug: z.string() }).nullable();
export const seoPublicMediaSchema = z.object({
  id,
  role: z.enum(SEO_MEDIA_ROLES),
  position: z.number(),
  decorative: z.boolean(),
  alt: z.string(),
  webpPath: z.string(),
  avifPath: z.string().nullable(),
  width: z.number(),
  height: z.number(),
  caption: z.string(),
  attribution: z.string(),
});
export const seoPublicLinkSchema = z.object({
  id,
  slug: z.string(),
  contentType: z.enum(SEO_CONTENT_TYPES),
  title: z.string(),
  summary: z.string(),
  relationType: z.enum(SEO_RELATION_TYPES),
  anchorText: z.string(),
  position: z.number(),
});
export const seoPublicContentSchema = z.object({
  id,
  contentType: z.enum(SEO_CONTENT_TYPES),
  slug: z.string(),
  languageCode: z.string(),
  countryCode: z.string().nullable(),
  originalPublishedAt: stamp,
  lastMeaningfulUpdateAt: stamp,
  category: publicCategory,
  document: z.unknown(),
  media: z.array(seoPublicMediaSchema),
  links: z.array(seoPublicLinkSchema),
});
export const seoPublicListSchema = z.object({
  rows: z.array(
    z.object({
      slug: z.string(),
      contentType: z.enum(SEO_CONTENT_TYPES),
      title: z.string(),
      summary: z.string(),
      languageCode: z.string(),
      countryCode: z.string().nullable(),
      originalPublishedAt: stamp,
      lastMeaningfulUpdateAt: stamp,
      category: publicCategory,
      images: z.array(seoPublicMediaSchema),
    }),
  ),
  hasMore: z.boolean(),
});
export const seoSitemapSchema = z.array(
  z.object({ slug: z.string(), contentType: z.enum(SEO_CONTENT_TYPES), lastModified: stamp }),
);
