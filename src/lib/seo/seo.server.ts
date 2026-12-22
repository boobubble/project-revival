import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import {
  seoCategorySchema,
  seoContentDetailSchema,
  seoContentRecordSchema,
  seoDashboardSchema,
  seoDocumentSchema,
  seoLatestDocumentsSchema,
  seoListResultSchema,
  seoMediaListSchema,
  seoQueueSchema,
  seoRevisionSchema,
  seoSitemapSchema,
  seoValidationContextSchema,
  seoWriteResultSchema,
} from "./seo.schemas";
import { emptySeoDocument, normalizeSeoDocument } from "./seo.document";
import { hasBlockingIssues, validateSeoContent } from "./seo.validation";
import type {
  SeoContentType,
  SeoDocument,
  SeoIssue,
  SeoSettings,
  SeoValidationIndex,
} from "./seo.types";

export type SeoClient = SupabaseClient<Database>;
type RpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

/** Messages safe to show an administrator. Anything not listed is reported generically. */
const MESSAGES: Record<string, string> = {
  seo_admin_required: "Administrator access is required.",
  seo_content_not_found: "This page no longer exists.",
  seo_content_archived: "This page is archived. Restore it before making changes.",
  seo_content_type_invalid: "Choose landing page or blog post.",
  seo_content_type_immutable: "The content type cannot be changed after creation.",
  seo_slug_invalid:
    "Use 3 to 80 lower-case letters, numbers and single hyphens for the web address.",
  seo_slug_reserved: "This web address is reserved for another part of Yaarzo.",
  seo_slug_taken: "Another page already uses this web address.",
  seo_published_slug_immutable: "The web address cannot change once a page has been published.",
  seo_published_locale_locked: "Unpublish the page before changing its language or country.",
  seo_category_not_found: "The chosen category no longer exists.",
  seo_category_disabled:
    "The page's category is switched off. Enable it or choose another before publishing.",
  seo_category_in_use:
    "This category is used by pages or has sub-categories. Switch it off instead of deleting it.",
  seo_category_cycle: "A category cannot sit inside itself or one of its own sub-categories.",
  seo_category_too_deep: "Categories are nested too deeply.",
  seo_stale_revision: "Someone saved a newer revision. Reload the page before saving again.",
  seo_no_changes: "There are no changes to save.",
  seo_revision_mismatch: "That revision does not belong to this page.",
  seo_revision_not_latest: "Only the latest revision can be sent for review or published.",
  seo_revision_not_in_review: "That revision is not the one currently in review.",
  seo_not_in_review: "This page is not in review. Submit the revision first.",
  seo_not_approved: "This exact revision has not been approved.",
  seo_already_approved: "This revision is already approved.",
  seo_nothing_to_revoke: "There is no approval to revoke for this revision.",
  seo_notes_required: "Add a short note explaining the decision.",
  seo_decision_invalid: "Choose approve, reject or revoke.",
  seo_checksum_mismatch: "The revision changed since it was reviewed. Reload and review it again.",
  seo_title_missing: "Add a title before sending the page for review.",
  seo_media_missing: "An image used on this page is no longer in the library.",
  seo_media_not_ready: "An image used on this page is archived or missing.",
  seo_media_alt_missing: "Every meaningful image needs a description (ALT text).",
  seo_media_in_use: "This image is used by a page and cannot be archived.",
  seo_media_path_invalid: "The image could not be recorded.",
  seo_relation_target_invalid: "A linked page no longer exists, or the page links to itself.",
  seo_not_published: "This page is not published.",
  seo_not_archived: "This item is not archived.",
  seo_action_invalid: "Choose unpublish or archive.",
  seo_review_date_past: "The next review date must be in the future.",
  seo_immutable_record: "Saved revisions, approvals and history cannot be changed.",
};
const FALLBACK = "The request could not be completed. Please try again.";

export class SeoError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
export function seoErrorMessage(error: { message: string; code?: string }): {
  code: string;
  message: string;
} {
  const code =
    /seo_[a-z_]+/.exec(error.message)?.[0] ??
    (error.code === "42501" ? "seo_admin_required" : "unknown");
  return { code, message: MESSAGES[code] ?? FALLBACK };
}

/** The only place SEO database functions are called. Results are validated by the caller's schema. */
export async function seoRpc<S extends z.ZodType>(
  client: SeoClient,
  name: string,
  args: Record<string, unknown>,
  schema: S,
): Promise<z.infer<S>> {
  const { data, error } = await (client as unknown as RpcClient).rpc(name, args);
  if (error) {
    const friendly = seoErrorMessage(error);
    if (friendly.code === "unknown") console.error(`[SEO] ${name} failed:`, error.message);
    throw new SeoError(friendly.code, friendly.message);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error(`[SEO] ${name} returned an unexpected shape:`, parsed.error.issues.slice(0, 3));
    throw new SeoError("unknown", FALLBACK);
  }
  return parsed.data;
}

/** Fails closed: any error from the role check counts as "not an administrator". */
export async function requireSeoAdmin(client: SeoClient): Promise<void> {
  const { requirePlatformAdmin } = await import("@/lib/social/social.server");
  await requirePlatformAdmin(client);
}

export function readSeoDocument(snapshot: unknown): SeoDocument {
  const parsed = seoDocumentSchema.safeParse(snapshot);
  return parsed.success ? parsed.data : emptySeoDocument();
}

export async function loadValidationIndex(client: SeoClient): Promise<SeoValidationIndex> {
  return seoRpc(client, "seo_admin_validation_context", {}, seoValidationContextSchema);
}

export async function loadDashboard(client: SeoClient) {
  const [counts, documents, index, queue] = await Promise.all([
    seoRpc(client, "seo_admin_dashboard", {}, seoDashboardSchema),
    seoRpc(client, "seo_admin_latest_documents", { _limit: 200 }, seoLatestDocumentsSchema),
    loadValidationIndex(client),
    seoRpc(client, "seo_admin_approval_queue", {}, seoQueueSchema),
  ]);
  const problems = documents
    .map(({ content, snapshot }) => {
      const issues = validateSeoContent({
        contentId: content.id,
        contentType: content.contentType,
        settings: settingsOf(content),
        document: readSeoDocument(snapshot),
        index,
      });
      return {
        id: content.id,
        slug: content.slug,
        contentType: content.contentType,
        status: content.status,
        title: readSeoDocument(snapshot).title || content.slug,
        errors: issues.filter((i) => i.severity === "error").length,
        warnings: issues.filter((i) => i.severity === "warning").length,
      };
    })
    .filter((row) => row.errors + row.warnings > 0);
  const upcoming = await seoRpc(
    client,
    "seo_admin_review_schedule",
    {
      _content_type: null,
      _country_code: null,
      _language_code: null,
      _before: new Date(Date.now() + 30 * 86400000).toISOString(),
    },
    seoListResultSchema.shape.rows,
  );
  return {
    counts,
    validation: {
      pagesWithErrors: problems.filter((p) => p.errors > 0).length,
      pagesWithWarnings: problems.filter((p) => p.errors === 0).length,
      rows: problems.sort((a, b) => b.errors - a.errors).slice(0, 12),
    },
    upcoming: upcoming.slice(0, 8),
    pending: queue.slice(0, 8).map((item) => ({
      id: item.content.id,
      title: item.content.title ?? item.content.slug,
      contentType: item.content.contentType,
      revisionNumber: item.revision.revisionNumber,
      decision: item.decision,
    })),
  };
}

function settingsOf(content: z.infer<typeof seoContentRecordSchema>): SeoSettings {
  return {
    slug: content.slug,
    languageCode: content.languageCode,
    countryCode: content.countryCode,
    categoryId: content.categoryId,
  };
}

export async function loadContentDetail(client: SeoClient, id: string) {
  const [detail, index, categories] = await Promise.all([
    seoRpc(client, "seo_admin_get_content", { _content_id: id }, seoContentDetailSchema),
    loadValidationIndex(client),
    loadCategories(client),
  ]);
  return { detail, document: readSeoDocument(detail.latest.snapshot), index, categories };
}

export async function loadCategories(client: SeoClient) {
  return seoRpc(client, "seo_admin_list_categories", {}, seoCategorySchema.array());
}

export async function loadRevision(client: SeoClient, id: string) {
  const revision = await seoRpc(
    client,
    "seo_admin_get_revision",
    { _revision_id: id },
    seoRevisionSchema,
  );
  return { ...revision, document: readSeoDocument(revision.snapshot) };
}

export async function createContent(
  client: SeoClient,
  input: {
    contentType: SeoContentType;
    slug: string;
    languageCode: string;
    countryCode: string | null;
    categoryId: string | null;
    document: SeoDocument;
    changeSummary: string;
  },
) {
  const index = await loadValidationIndex(client);
  const document = normalizeSeoDocument(input.document, index.contents, null);
  return seoRpc(
    client,
    "seo_create_content",
    {
      _content_type: input.contentType,
      _slug: input.slug,
      _language_code: input.languageCode,
      _country_code: input.countryCode,
      _category_id: input.categoryId,
      _snapshot: document,
      _change_summary: input.changeSummary,
    },
    seoWriteResultSchema,
  );
}

export async function saveRevision(
  client: SeoClient,
  input: {
    contentId: string;
    expectedRevisionNumber: number;
    document: SeoDocument;
    changeSummary: string;
  },
) {
  const index = await loadValidationIndex(client);
  const document = normalizeSeoDocument(input.document, index.contents, input.contentId);
  return seoRpc(
    client,
    "seo_save_revision",
    {
      _content_id: input.contentId,
      _expected_revision_number: input.expectedRevisionNumber,
      _snapshot: document,
      _change_summary: input.changeSummary,
    },
    seoWriteResultSchema,
  );
}

/** Re-validates the stored revision on the server; the browser's own check is never trusted. */
export async function validateStoredRevision(
  client: SeoClient,
  contentId: string,
  revisionId: string,
): Promise<SeoIssue[]> {
  const [detail, revision, index] = await Promise.all([
    seoRpc(client, "seo_admin_get_content", { _content_id: contentId }, seoContentDetailSchema),
    seoRpc(client, "seo_admin_get_revision", { _revision_id: revisionId }, seoRevisionSchema),
    loadValidationIndex(client),
  ]);
  if (revision.contentId !== contentId)
    throw new SeoError("seo_revision_mismatch", MESSAGES["seo_revision_mismatch"] ?? FALLBACK);
  const parsed = seoDocumentSchema.safeParse(revision.snapshot);
  if (!parsed.success)
    return [
      {
        code: "document_unreadable",
        severity: "error",
        field: "blocks",
        message: "This revision uses a format that can no longer be read. Save it again.",
      },
    ];
  return validateSeoContent({
    contentId,
    contentType: detail.content.contentType,
    settings: settingsOf(detail.content),
    document: parsed.data,
    index,
  });
}

export async function submitRevision(client: SeoClient, contentId: string, revisionId: string) {
  const issues = await validateStoredRevision(client, contentId, revisionId);
  if (hasBlockingIssues(issues)) return { submitted: false as const, issues };
  await seoRpc(
    client,
    "seo_submit_revision",
    { _content_id: contentId, _revision_id: revisionId },
    seoContentRecordSchema,
  );
  return { submitted: true as const, issues };
}

export async function loadApprovalQueue(client: SeoClient) {
  const [queue, index] = await Promise.all([
    seoRpc(client, "seo_admin_approval_queue", {}, seoQueueSchema),
    loadValidationIndex(client),
  ]);
  return queue.map((item) => {
    const document = readSeoDocument(item.revision.snapshot);
    return {
      content: item.content,
      decision: item.decision,
      revision: {
        id: item.revision.id,
        revisionNumber: item.revision.revisionNumber,
        checksum: item.revision.checksum,
        changeSummary: item.revision.changeSummary,
        createdByName: item.revision.createdByName,
        createdAt: item.revision.createdAt,
      },
      document,
      baseline: item.baseline
        ? {
            revisionNumber: item.baseline.revisionNumber,
            document: readSeoDocument(item.baseline.snapshot),
          }
        : null,
      issues: validateSeoContent({
        contentId: item.content.id,
        contentType: item.content.contentType,
        settings: settingsOf(item.content),
        document,
        index,
      }),
    };
  });
}

export async function loadSitemapOverview(client: SeoClient) {
  const [published, eligible] = await Promise.all([
    seoRpc(
      client,
      "seo_admin_list_contents",
      {
        _content_type: null,
        _status: "published",
        _search: "",
        _language_code: null,
        _country_code: null,
        _page: 0,
      },
      seoListResultSchema,
    ),
    seoRpc(client, "seo_public_sitemap", {}, seoSitemapSchema),
  ]);
  const included = new Set(eligible.map((entry) => `${entry.contentType}:${entry.slug}`));
  return {
    included: eligible,
    excluded: published.rows
      .filter((row) => !included.has(`${row.contentType}:${row.slug}`))
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        contentType: row.contentType,
        title: row.title ?? row.slug,
        reason: row.noindex ? "Hidden from search (noindex)" : "Not eligible",
      })),
    hasMore: published.hasMore,
  };
}

export { seoListResultSchema, seoMediaListSchema };
