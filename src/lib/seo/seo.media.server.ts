import {
  SEO_MEDIA_MAX_BYTES,
  SEO_MEDIA_PRIVATE_BUCKET,
  SEO_MEDIA_PUBLIC_BUCKET,
} from "./seo.constants";
import { checkUploadedImage, sameAspect, seoMediaPaths } from "./seo.media";
import { seoMediaListSchema, seoMediaRowSchema } from "./seo.schemas";
import { SeoError, seoRpc, type SeoClient } from "./seo.server";
import type { SeoMediaPreview, SeoMediaRow } from "./seo.types";

// Storage is reached with the service role only, and only after the caller's administrator role
// has been verified by the calling server function. No browser can read or write these buckets.
async function storage() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin.storage;
}

async function bytesOf(value: FormDataEntryValue | null, label: string, required: boolean) {
  if (!(value instanceof File)) {
    if (required) throw new SeoError("media_invalid", `Choose the ${label} image file.`);
    return null;
  }
  if (value.size > SEO_MEDIA_MAX_BYTES)
    throw new SeoError("media_invalid", `The ${label} file is larger than 15 MB.`);
  return new Uint8Array(await value.arrayBuffer());
}

/**
 * Stores an upload: the untouched original plus its optimized copies, all in the private bucket.
 * File type and size come from the bytes themselves; the names and types the browser sent are ignored.
 */
export async function storeSeoMedia(client: SeoClient, form: FormData): Promise<SeoMediaPreview> {
  const original = await bytesOf(form.get("original"), "original", true);
  const webp = await bytesOf(form.get("webp"), "WebP", true);
  const avif = await bytesOf(form.get("avif"), "AVIF", false);
  if (!original || !webp) throw new SeoError("media_invalid", "Choose an image file.");

  const originalCheck = checkUploadedImage(original, "original");
  if (!originalCheck.ok) throw new SeoError("media_invalid", originalCheck.error);
  const webpCheck = checkUploadedImage(webp, "WebP");
  if (
    !webpCheck.ok ||
    webpCheck.image.mime !== "image/webp" ||
    !sameAspect(originalCheck.image, webpCheck.image)
  )
    throw new SeoError(
      "media_invalid",
      "The optimized WebP copy does not match the original image.",
    );
  let avifBytes: Uint8Array | null = null;
  if (avif) {
    const avifCheck = checkUploadedImage(avif, "AVIF");
    if (
      !avifCheck.ok ||
      avifCheck.image.mime !== "image/avif" ||
      !sameAspect(originalCheck.image, avifCheck.image)
    )
      throw new SeoError(
        "media_invalid",
        "The optimized AVIF copy does not match the original image.",
      );
    avifBytes = avif;
  }

  const text = (key: string, max: number) =>
    String(form.get(key) ?? "")
      .trim()
      .slice(0, max);
  const id = crypto.randomUUID();
  const paths = seoMediaPaths(id, originalCheck.image, avifBytes !== null);
  const bucket = (await storage()).from(SEO_MEDIA_PRIVATE_BUCKET);
  const uploaded: string[] = [];
  const put = async (path: string, bytes: Uint8Array, contentType: string) => {
    const { error } = await bucket.upload(path, bytes, {
      contentType,
      upsert: false,
      cacheControl: "3600",
    });
    if (error)
      throw new SeoError("media_storage", "The image could not be stored. Please try again.");
    uploaded.push(path);
  };
  try {
    await put(paths.originalPath, original, originalCheck.image.mime);
    await put(paths.webpPath, webp, "image/webp");
    if (avifBytes && paths.avifPath) await put(paths.avifPath, avifBytes, "image/avif");
    const row = await seoRpc(
      client,
      "seo_record_media",
      {
        _id: id,
        _original_path: paths.originalPath,
        _webp_path: paths.webpPath,
        _avif_path: paths.avifPath,
        _mime_type: originalCheck.image.mime,
        _file_size_bytes: original.length,
        _width: originalCheck.image.width,
        _height: originalCheck.image.height,
        _alt_text: text("altText", 300),
        _caption: text("caption", 500),
        _attribution: text("attribution", 300),
      },
      seoMediaRowSchema,
    );
    return (await withPreviews([row]))[0] ?? { ...row, previewUrl: null };
  } catch (error) {
    if (uploaded.length > 0) await bucket.remove(uploaded);
    throw error;
  }
}

/** Short-lived addresses for administrators to view private images. */
export async function withPreviews(rows: SeoMediaRow[]): Promise<SeoMediaPreview[]> {
  if (rows.length === 0) return [];
  const { data } = await (await storage()).from(SEO_MEDIA_PRIVATE_BUCKET).createSignedUrls(
    rows.map((row) => row.webpPath),
    3600,
  );
  const urls = new Map(
    (data ?? []).map((entry) => [entry.path, entry.error ? null : entry.signedUrl]),
  );
  return rows.map((row) => ({ ...row, previewUrl: urls.get(row.webpPath) ?? null }));
}

export async function listSeoMedia(
  client: SeoClient,
  input: { search: string; status: string | null; page: number },
) {
  const result = await seoRpc(
    client,
    "seo_admin_list_media",
    { _search: input.search, _status: input.status, _page: input.page },
    seoMediaListSchema,
  );
  return { rows: await withPreviews(result.rows), hasMore: result.hasMore };
}

type Variant = { webpPath: string; avifPath: string | null };
const variantPaths = (items: Variant[]) =>
  items.flatMap((item) => (item.avifPath ? [item.webpPath, item.avifPath] : [item.webpPath]));

/** Copies optimized variants into the bucket published pages are served from. Originals never leave the private bucket. */
export async function promoteSeoMedia(items: Variant[]): Promise<string[]> {
  const store = await storage();
  const copied: string[] = [];
  for (const path of variantPaths(items)) {
    const source = await store.from(SEO_MEDIA_PRIVATE_BUCKET).download(path);
    if (source.error || !source.data) {
      await demoteSeoMediaPaths(copied);
      throw new SeoError(
        "seo_media_not_ready",
        "An image file is missing from storage. Upload it again.",
      );
    }
    const { error } = await store.from(SEO_MEDIA_PUBLIC_BUCKET).upload(path, source.data, {
      contentType: path.endsWith(".avif") ? "image/avif" : "image/webp",
      upsert: true,
      cacheControl: "86400",
    });
    if (error) {
      await demoteSeoMediaPaths(copied);
      throw new SeoError("media_storage", "An image could not be prepared for publication.");
    }
    copied.push(path);
  }
  return copied;
}

export async function demoteSeoMediaPaths(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await (await storage()).from(SEO_MEDIA_PUBLIC_BUCKET).remove(paths);
  if (error) console.error("[SEO] published image copies could not be removed:", error.message);
}
export async function demoteSeoMedia(items: Variant[]): Promise<void> {
  await demoteSeoMediaPaths(variantPaths(items));
}

/**
 * Reads one optimized image only while the database ties it to a currently published revision.
 * This fails closed if authorization cannot be checked, so a leftover storage object is never enough.
 */
export async function readPublishedSeoMedia(path: string): Promise<Blob | null> {
  const match =
    /^media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/image\.(webp|avif)$/.exec(
      path,
    );
  const mediaId = match?.[1];
  const variant = match?.[2];
  if (!mediaId || (variant !== "webp" && variant !== "avif")) return null;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: authorized, error: authorizationError } = await supabaseAdmin.rpc(
    "seo_private_public_media_authorized",
    { _media_id: mediaId, _variant: variant },
  );
  if (authorizationError) {
    console.error("[SEO] public media authorization failed:", authorizationError.message);
    return null;
  }
  if (authorized !== true) return null;

  const { data, error } = await supabaseAdmin.storage.from(SEO_MEDIA_PUBLIC_BUCKET).download(path);
  return error || !data ? null : data;
}
