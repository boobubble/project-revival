// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  const calls: string[] = [];
  const state = { failUpload: false, mediaAuthorized: false, mediaAuthorizationError: false };
  const bucket = (name: string) => ({
    download: vi.fn(async (path: string) => {
      calls.push(`download ${name} ${path}`);
      return { data: new Blob(["x"]), error: null };
    }),
    upload: vi.fn(async (path: string) => {
      calls.push(`upload ${name} ${path}`);
      return state.failUpload
        ? { data: null, error: { message: "no" } }
        : { data: { path }, error: null };
    }),
    remove: vi.fn(async (paths: string[]) => {
      calls.push(`remove ${name} ${paths.join(",")}`);
      return { data: [], error: null };
    }),
    createSignedUrls: vi.fn(async (paths: string[]) => ({
      data: paths.map((path) => ({ path, signedUrl: `signed:${path}`, error: null })),
      error: null,
    })),
  });
  return { calls, state, from: vi.fn((name: string) => bucket(name)) };
});
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: { from: storage.from },
    rpc: vi.fn(async (name: string) => {
      storage.calls.push(`authorize ${name}`);
      return storage.state.mediaAuthorizationError
        ? { data: null, error: { message: "authorization unavailable" } }
        : { data: storage.state.mediaAuthorized, error: null };
    }),
  },
}));

import { publishRevision, unpublishContent } from "@/lib/seo/seo.publishing.server";
import { readPublishedSeoMedia, storeSeoMedia } from "@/lib/seo/seo.media.server";
import { isPublicSlug, loadPublicContent } from "@/lib/seo/seo.public.server";
import {
  requireSeoAdmin,
  SeoError,
  seoErrorMessage,
  submitRevision,
  type SeoClient,
} from "@/lib/seo/seo.server";

const CONTENT = "11111111-1111-4111-8111-111111111111";
const REVISION = "22222222-2222-4222-8222-222222222222";
const MEDIA = "33333333-3333-4333-8333-333333333333";
const CHECKSUM = "a".repeat(64);
const record = {
  id: CONTENT,
  contentType: "blog_post",
  slug: "a-post",
  status: "published",
  categoryId: null,
  languageCode: "en",
  countryCode: null,
  publishedRevisionId: REVISION,
  reviewRevisionId: null,
  originalPublishedAt: "2026-12-01T00:00:00Z",
  lastMeaningfulUpdateAt: "2026-12-01T00:00:00Z",
  nextReviewAt: null,
  lastReviewedAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};
type Handler = (args: Record<string, unknown>) => {
  data?: unknown;
  error?: { message: string; code?: string };
};
function client(handlers: Record<string, Handler>) {
  const called: Array<{ name: string; args: Record<string, unknown> }> = [];
  const rpc = async (name: string, args: Record<string, unknown>) => {
    called.push({ name, args });
    storage.calls.push(`rpc ${name}`);
    const result = handlers[name]?.(args) ?? { error: { message: `unexpected ${name}` } };
    return { data: result.data ?? null, error: result.error ?? null };
  };
  return { api: { rpc } as unknown as SeoClient, called };
}
const input = { contentId: CONTENT, revisionId: REVISION, checksum: CHECKSUM, meaningful: true };
const media = (status: string) => ({
  id: MEDIA,
  status,
  originalPath: `media/${MEDIA}/original.jpg`,
  webpPath: `media/${MEDIA}/image.webp`,
  avifPath: `media/${MEDIA}/image.avif`,
});

beforeEach(() => {
  storage.calls.length = 0;
  storage.state.failUpload = false;
  storage.state.mediaAuthorized = false;
  storage.state.mediaAuthorizationError = false;
});

describe("SEO publishing on the server", () => {
  it("does not copy any image or publish when the database refuses the revision", async () => {
    const { api, called } = client({
      seo_publish_check: () => ({ error: { message: "seo_not_approved" } }),
    });
    await expect(publishRevision(api, input)).rejects.toThrow(
      "This exact revision has not been approved.",
    );
    expect(called.map((c) => c.name)).toEqual(["seo_publish_check"]);
    expect(storage.calls).toEqual(["rpc seo_publish_check"]);
  });
  it("verifies, copies only optimized images, then publishes the exact revision and checksum", async () => {
    const { api, called } = client({
      seo_publish_check: () => ({ data: { media: [media("staged")] } }),
      seo_publish_revision: () => ({ data: record }),
    });
    await expect(publishRevision(api, input)).resolves.toMatchObject({ status: "published" });
    expect(storage.calls).toEqual([
      "rpc seo_publish_check",
      `download seo-media-private media/${MEDIA}/image.webp`,
      `upload seo-media-public media/${MEDIA}/image.webp`,
      `download seo-media-private media/${MEDIA}/image.avif`,
      `upload seo-media-public media/${MEDIA}/image.avif`,
      "rpc seo_publish_revision",
    ]);
    expect(storage.calls.join(" ")).not.toContain("original.jpg");
    expect(called[1]?.args).toEqual({
      _content_id: CONTENT,
      _revision_id: REVISION,
      _checksum: CHECKSUM,
      _meaningful: true,
    });
    expect(Object.keys(called[1]?.args ?? {})).not.toContain("approved");
  });
  it("removes newly copied images again when publication fails", async () => {
    const { api } = client({
      seo_publish_check: () => ({ data: { media: [media("staged")] } }),
      seo_publish_revision: () => ({ error: { message: "seo_checksum_mismatch" } }),
    });
    await expect(publishRevision(api, input)).rejects.toBeInstanceOf(SeoError);
    expect(storage.calls.at(-1)).toBe(
      `remove seo-media-public media/${MEDIA}/image.webp,media/${MEDIA}/image.avif`,
    );
  });
  it("leaves images that were already published in place when a later publication fails", async () => {
    const { api } = client({
      seo_publish_check: () => ({ data: { media: [media("published")] } }),
      seo_publish_revision: () => ({ error: { message: "seo_not_approved" } }),
    });
    await expect(publishRevision(api, input)).rejects.toBeInstanceOf(SeoError);
    expect(storage.calls.some((call) => call.startsWith("remove"))).toBe(false);
  });
  it("stops before publishing when an image cannot be prepared", async () => {
    storage.state.failUpload = true;
    const { api, called } = client({
      seo_publish_check: () => ({ data: { media: [media("staged")] } }),
      seo_publish_revision: () => ({ data: record }),
    });
    await expect(publishRevision(api, input)).rejects.toThrow(
      "An image could not be prepared for publication.",
    );
    expect(called.map((c) => c.name)).toEqual(["seo_publish_check"]);
  });
  it("removes public copies of images that are no longer used after unpublishing", async () => {
    const { api } = client({
      seo_unpublish_content: () => ({
        data: {
          status: "draft",
          demotedMedia: [{ id: MEDIA, webpPath: `media/${MEDIA}/image.webp`, avifPath: null }],
        },
      }),
    });
    await expect(
      unpublishContent(api, { contentId: CONTENT, action: "unpublish", reason: "" }),
    ).resolves.toEqual({ status: "draft" });
    expect(storage.calls.at(-1)).toBe(`remove seo-media-public media/${MEDIA}/image.webp`);
  });
});

describe("SEO public media authorization", () => {
  it("serves an optimized variant only after the database authorizes it", async () => {
    storage.state.mediaAuthorized = true;
    const file = await readPublishedSeoMedia(`media/${MEDIA}/image.webp`);
    expect(file).toBeInstanceOf(Blob);
    expect(storage.calls).toEqual([
      "authorize seo_private_public_media_authorized",
      `download seo-media-public media/${MEDIA}/image.webp`,
    ]);
  });

  it("fails closed for denied or unavailable authorization without reading storage", async () => {
    await expect(readPublishedSeoMedia(`media/${MEDIA}/image.webp`)).resolves.toBeNull();
    storage.state.mediaAuthorizationError = true;
    await expect(readPublishedSeoMedia(`media/${MEDIA}/image.avif`)).resolves.toBeNull();
    expect(storage.calls.filter((call) => call.startsWith("download"))).toEqual([]);
  });

  it("rejects originals, malformed IDs and traversal before authorization or storage", async () => {
    for (const path of [
      `media/${MEDIA}/original.jpg`,
      "media/not-a-uuid/image.webp",
      `media/${MEDIA}/../image.webp`,
      `media/${MEDIA}/image.png`,
    ]) {
      await expect(readPublishedSeoMedia(path)).resolves.toBeNull();
    }
    expect(storage.calls).toEqual([]);
  });
});

describe("SEO server safeguards", () => {
  it("fails closed when the administrator role cannot be confirmed", async () => {
    const withRole = (data: unknown, error: { message: string } | null) =>
      ({ rpc: async () => ({ data, error }) }) as unknown as SeoClient;
    await expect(requireSeoAdmin(withRole(true, null))).resolves.toBeUndefined();
    await expect(requireSeoAdmin(withRole(false, null))).rejects.toThrow(
      "Administrator access is required.",
    );
    await expect(requireSeoAdmin(withRole(null, null))).rejects.toThrow(
      "Administrator access is required.",
    );
    await expect(requireSeoAdmin(withRole(true, { message: "network" }))).rejects.toThrow(
      "Administrator access is required.",
    );
  });
  it("turns database refusals into safe messages and hides everything else", () => {
    expect(seoErrorMessage({ message: "seo_slug_taken" }).message).toBe(
      "Another page already uses this web address.",
    );
    expect(
      seoErrorMessage({ message: "permission denied for function x", code: "42501" }).message,
    ).toBe("Administrator access is required.");
    expect(seoErrorMessage({ message: 'relation "secret_table" does not exist' })).toEqual({
      code: "unknown",
      message: "The request could not be completed. Please try again.",
    });
  });
  it("re-checks a revision on the server and does not submit one with problems", async () => {
    const detail = {
      content: {
        ...record,
        status: "draft",
        publishedRevisionId: null,
        title: "",
        noindex: false,
        latestRevisionId: REVISION,
        latestRevisionNumber: 1,
        reviewDecision: null,
        categoryName: null,
      },
      latest: {
        id: REVISION,
        contentId: CONTENT,
        revisionNumber: 1,
        checksum: CHECKSUM,
        changeSummary: "",
        createdBy: CONTENT,
        createdByName: null,
        createdAt: "2026-12-01T00:00:00Z",
        snapshot: {},
      },
      revisions: [],
      approvals: [],
      history: [],
    };
    const revision = {
      ...detail.latest,
      snapshot: {
        version: 1,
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
      },
    };
    const { api, called } = client({
      seo_admin_get_content: () => ({ data: detail }),
      seo_admin_get_revision: () => ({ data: revision }),
      seo_admin_validation_context: () => ({ data: { contents: [], media: [], categories: [] } }),
      seo_submit_revision: () => ({ data: record }),
    });
    const result = await submitRevision(api, CONTENT, REVISION);
    expect(result.submitted).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(["title_missing", "h1_missing", "body_empty"]),
    );
    expect(called.map((c) => c.name)).not.toContain("seo_submit_revision");
  });
  it("stores a valid original and optimized WebP privately, then creates an admin preview", async () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    png.set([0x49, 0x48, 0x44, 0x52], 12);
    png[19] = 1;
    png[23] = 1;
    const webp = new Uint8Array(30);
    webp.set([0x52, 0x49, 0x46, 0x46]);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    webp.set([0x56, 0x50, 0x38, 0x58], 12);
    const { api } = client({
      seo_record_media: (args) => ({
        data: {
          id: args["_id"],
          originalPath: args["_original_path"],
          webpPath: args["_webp_path"],
          avifPath: null,
          mimeType: "image/png",
          fileSizeBytes: png.length,
          width: 1,
          height: 1,
          altText: "Friends chatting",
          caption: "",
          attribution: "",
          status: "staged",
          createdAt: "2026-12-01T00:00:00Z",
          usageCount: 0,
        },
      }),
    });
    const form = new FormData();
    form.set("original", new File([png], "original.png"));
    form.set("webp", new File([webp], "image.webp"));
    form.set("altText", "Friends chatting");
    const result = await storeSeoMedia(api, form);
    expect(result.status).toBe("staged");
    expect(result.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.previewUrl).toBe(`signed:media/${result.id}/image.webp`);
    expect(storage.calls).toEqual([
      `upload seo-media-private media/${result.id}/original.png`,
      `upload seo-media-private media/${result.id}/image.webp`,
      "rpc seo_record_media",
    ]);
    expect(storage.calls.join(" ")).not.toContain("upload seo-media-public");
  });

  it("refuses an SVG or a mislabelled file before anything is stored", async () => {
    const { api, called } = client({});
    const form = new FormData();
    form.set(
      "original",
      new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], "photo.png", { type: "image/png" }),
    );
    form.set("webp", new File(["not an image"], "image.webp", { type: "image/webp" }));
    await expect(storeSeoMedia(api, form)).rejects.toThrow(
      "not a valid JPEG, PNG, WebP or AVIF image",
    );
    expect(storage.calls).toEqual([]);
    expect(called).toEqual([]);
    await expect(storeSeoMedia(api, new FormData())).rejects.toThrow(
      "Choose the original image file.",
    );
  });
  it("never asks the database about reserved or malformed public addresses", async () => {
    for (const slug of ["admin", "api", "blog", "Has-Upper", "a", "../etc", "x".repeat(81)]) {
      expect(isPublicSlug(slug)).toBe(false);
      await expect(loadPublicContent(slug, "landing_page")).resolves.toBeNull();
    }
    expect(isPublicSlug("free-chatrooms-india")).toBe(true);
  });
});
