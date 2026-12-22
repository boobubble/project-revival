import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  seoCategoryInputSchema,
  seoCategorySchema,
  seoContentRecordSchema,
  seoCreateInputSchema,
  seoDecisionInputSchema,
  seoIdSchema,
  seoListInputSchema,
  seoListResultSchema,
  seoMediaArchiveInputSchema,
  seoMediaListInputSchema,
  seoMediaRowSchema,
  seoMediaUpdateInputSchema,
  seoPublishInputSchema,
  seoReviewInputSchema,
  seoRevisionRefSchema,
  seoRollbackInputSchema,
  seoSaveInputSchema,
  seoScheduleInputSchema,
  seoSettingsInputSchema,
  seoUnpublishInputSchema,
} from "./seo.schemas";
import { z } from "zod";
import type { SeoIssue, SeoResult } from "./seo.types";
import type { SeoClient } from "./seo.server";

// Every function here is callable directly by any signed-in member, so each one verifies the
// administrator role on the server before doing anything, and answers are never cached.
async function admin(client: SeoClient) {
  setResponseHeader("Cache-Control", "private, no-store");
  const server = await import("./seo.server");
  await server.requireSeoAdmin(client);
  return server;
}
async function attempt<T>(work: () => Promise<T>): Promise<SeoResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    const { SeoError } = await import("./seo.server");
    if (error instanceof SeoError) return { ok: false, error: error.message };
    if (error instanceof Error && error.message === "Administrator access is required.")
      return { ok: false, error: error.message };
    console.error("[SEO] request failed:", error);
    return { ok: false, error: "The request could not be completed. Please try again." };
  }
}
const decisionResult = z.object({
  approvalId: z.string(),
  decision: z.string(),
  revisionId: z.string(),
});

// ---- reads ------------------------------------------------------------------------------------
export const getSeoDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await admin(context.supabase)).loadDashboard(context.supabase));

export const listSeoContents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoListInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    const server = await admin(context.supabase);
    return server.seoRpc(
      context.supabase,
      "seo_admin_list_contents",
      {
        _content_type: data.contentType,
        _status: data.status,
        _search: data.search,
        _language_code: data.languageCode,
        _country_code: data.countryCode,
        _page: data.page,
      },
      seoListResultSchema,
    );
  });

export const getSeoContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoIdSchema.parse(d))
  .handler(async ({ context, data }) => {
    const server = await admin(context.supabase);
    const loaded = await server.loadContentDetail(context.supabase, data.id);
    const { withPreviews } = await import("./seo.media.server");
    const ids = [...new Set(loaded.document.media.map((m) => m.mediaId))];
    const media = ids.length
      ? await withPreviews(
          (
            await server.seoRpc(
              context.supabase,
              "seo_admin_list_media",
              { _search: "", _status: null, _page: 0 },
              server.seoMediaListSchema,
            )
          ).rows.filter((row) => ids.includes(row.id)),
        )
      : [];
    const { snapshot: _snapshot, ...latest } = loaded.detail.latest;
    return {
      content: loaded.detail.content,
      latest,
      revisions: loaded.detail.revisions,
      approvals: loaded.detail.approvals,
      history: loaded.detail.history.map(({ details: _details, ...entry }) => entry),
      document: loaded.document,
      index: loaded.index,
      categories: loaded.categories,
      media,
    };
  });

export const getSeoEditorContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const server = await admin(context.supabase);
    const [index, categories] = await Promise.all([
      server.loadValidationIndex(context.supabase),
      server.loadCategories(context.supabase),
    ]);
    return { index, categories };
  });

export const getSeoRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoIdSchema.parse(d))
  .handler(async ({ context, data }) => {
    const server = await admin(context.supabase);
    const { snapshot: _snapshot, ...revision } = await server.loadRevision(
      context.supabase,
      data.id,
    );
    return revision;
  });

export const getSeoApprovalQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    (await admin(context.supabase)).loadApprovalQueue(context.supabase),
  );

export const getSeoReviewSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoScheduleInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    const server = await admin(context.supabase);
    return server.seoRpc(
      context.supabase,
      "seo_admin_review_schedule",
      {
        _content_type: data.contentType,
        _country_code: data.countryCode,
        _language_code: data.languageCode,
        _before: data.before,
      },
      seoListResultSchema.shape.rows,
    );
  });

export const getSeoSitemapOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    (await admin(context.supabase)).loadSitemapOverview(context.supabase),
  );

export const listSeoCategories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => (await admin(context.supabase)).loadCategories(context.supabase));

export const listSeoMediaLibrary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoMediaListInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    await admin(context.supabase);
    const { listSeoMedia } = await import("./seo.media.server");
    return listSeoMedia(context.supabase, data);
  });

// ---- writes -----------------------------------------------------------------------------------
export const createSeoContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoCreateInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => (await admin(context.supabase)).createContent(context.supabase, data)),
  );

export const saveSeoRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoSaveInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => (await admin(context.supabase)).saveRevision(context.supabase, data)),
  );

export const updateSeoSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoSettingsInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_update_content_settings",
        {
          _content_id: data.contentId,
          _slug: data.slug,
          _language_code: data.languageCode,
          _country_code: data.countryCode,
          _category_id: data.categoryId,
        },
        seoContentRecordSchema,
      );
    }),
  );

export const submitSeoRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoRevisionRefSchema.parse(d))
  .handler(async ({ context, data }): Promise<SeoResult<{ issues: SeoIssue[] }>> => {
    const result = await attempt(async () =>
      (await admin(context.supabase)).submitRevision(
        context.supabase,
        data.contentId,
        data.revisionId,
      ),
    );
    if (!result.ok) return result;
    if (!result.data.submitted)
      return {
        ok: false,
        error: "Fix the problems listed before sending this revision for review.",
        issues: result.data.issues,
      };
    return { ok: true, data: { issues: result.data.issues } };
  });

export const decideSeoRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoDecisionInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_record_approval",
        {
          _content_id: data.contentId,
          _revision_id: data.revisionId,
          _decision: data.decision,
          _notes: data.notes,
        },
        decisionResult,
      );
    }),
  );

export const publishSeoRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoPublishInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      await admin(context.supabase);
      const { publishRevision } = await import("./seo.publishing.server");
      return publishRevision(context.supabase, data);
    }),
  );

export const unpublishSeoContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoUnpublishInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      await admin(context.supabase);
      const { unpublishContent } = await import("./seo.publishing.server");
      return unpublishContent(context.supabase, data);
    }),
  );

export const restoreSeoContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoIdSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      await admin(context.supabase);
      const { restoreContent } = await import("./seo.publishing.server");
      return restoreContent(context.supabase, data.id);
    }),
  );

export const rollbackSeoContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoRollbackInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      await admin(context.supabase);
      const { rollbackContent } = await import("./seo.publishing.server");
      return rollbackContent(context.supabase, data);
    }),
  );

export const completeSeoReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoReviewInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_complete_review",
        { _content_id: data.contentId, _next_review_at: data.nextReviewAt },
        seoContentRecordSchema,
      );
    }),
  );

export const saveSeoCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoCategoryInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_save_category",
        {
          _id: data.id,
          _name: data.name,
          _slug: data.slug,
          _description: data.description,
          _parent_id: data.parentId,
          _enabled: data.enabled,
        },
        seoCategorySchema,
      );
    }),
  );

export const deleteSeoCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoIdSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_delete_category",
        { _id: data.id },
        z.object({ deleted: z.boolean() }),
      );
    }),
  );

export const uploadSeoMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("An image upload is required.");
    return d;
  })
  .handler(({ context, data }) =>
    attempt(async () => {
      await admin(context.supabase);
      const { storeSeoMedia } = await import("./seo.media.server");
      return storeSeoMedia(context.supabase, data);
    }),
  );

export const updateSeoMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoMediaUpdateInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      return server.seoRpc(
        context.supabase,
        "seo_update_media",
        {
          _id: data.id,
          _alt_text: data.altText,
          _caption: data.caption,
          _attribution: data.attribution,
        },
        seoMediaRowSchema,
      );
    }),
  );

export const archiveSeoMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => seoMediaArchiveInputSchema.parse(d))
  .handler(({ context, data }) =>
    attempt(async () => {
      const server = await admin(context.supabase);
      const row = await server.seoRpc(
        context.supabase,
        "seo_set_media_archived",
        { _id: data.id, _archived: data.archived },
        seoMediaRowSchema,
      );
      if (data.archived) {
        const { demoteSeoMedia } = await import("./seo.media.server");
        await demoteSeoMedia([row]);
      }
      return row;
    }),
  );
