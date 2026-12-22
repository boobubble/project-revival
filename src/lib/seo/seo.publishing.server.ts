import {
  seoContentRecordSchema,
  seoPublishCheckSchema,
  seoUnpublishResultSchema,
  seoWriteResultSchema,
} from "./seo.schemas";
import { demoteSeoMedia, demoteSeoMediaPaths, promoteSeoMedia } from "./seo.media.server";
import { seoRpc, type SeoClient } from "./seo.server";

/**
 * Publishes one exact revision. The database decides whether it may be published (submitted,
 * approved, unchanged checksum, images ready); nothing the browser sends can stand in for that.
 * Order: verify → copy approved images to the published bucket → publish in one transaction.
 * If the final step fails, newly copied images are removed again.
 */
export async function publishRevision(
  client: SeoClient,
  input: { contentId: string; revisionId: string; checksum: string; meaningful: boolean },
) {
  const args = {
    _content_id: input.contentId,
    _revision_id: input.revisionId,
    _checksum: input.checksum,
  };
  const check = await seoRpc(client, "seo_publish_check", args, seoPublishCheckSchema);
  const staged = check.media.filter((item) => item.status !== "published");
  await promoteSeoMedia(check.media);
  try {
    return await seoRpc(
      client,
      "seo_publish_revision",
      { ...args, _meaningful: input.meaningful },
      seoContentRecordSchema,
    );
  } catch (error) {
    await demoteSeoMedia(staged);
    throw error;
  }
}

export async function unpublishContent(
  client: SeoClient,
  input: { contentId: string; action: "unpublish" | "archive"; reason: string },
) {
  const result = await seoRpc(
    client,
    "seo_unpublish_content",
    { _content_id: input.contentId, _action: input.action, _reason: input.reason },
    seoUnpublishResultSchema,
  );
  await demoteSeoMedia(result.demotedMedia);
  return { status: result.status };
}

export async function restoreContent(client: SeoClient, contentId: string) {
  return seoRpc(client, "seo_restore_content", { _content_id: contentId }, seoContentRecordSchema);
}

/** A rollback never republishes anything: it creates a new draft revision that must be reviewed again. */
export async function rollbackContent(
  client: SeoClient,
  input: { contentId: string; revisionId: string; expectedRevisionNumber: number },
) {
  return seoRpc(
    client,
    "seo_rollback_content",
    {
      _content_id: input.contentId,
      _revision_id: input.revisionId,
      _expected_revision_number: input.expectedRevisionNumber,
    },
    seoWriteResultSchema,
  );
}

export { demoteSeoMediaPaths };
