// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the exact SEO migration that was applied to the live project against an embedded
// PostgreSQL with worst-case default privileges. This is not a hosted Supabase end-to-end run.
const ADMIN = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";
const MARKER = "-- yaarzo-seo-cms";
let db: PGlite;
let counter = 0;

type Outcome = { rows: Record<string, unknown>[]; error: string | null };
async function as(
  uid: string | null,
  role: "anon" | "authenticated" | "service_role" | "postgres",
  sql: string,
  params: unknown[] = [],
): Promise<Outcome> {
  await db.query("SELECT set_config('test.uid',$1,false)", [uid ?? ""]);
  if (role !== "postgres") await db.exec(`SET ROLE ${role}`);
  try {
    const result = await db.query<Record<string, unknown>>(sql, params);
    return { rows: result.rows, error: null };
  } catch (error) {
    return { rows: [], error: error instanceof Error ? error.message : String(error) };
  } finally {
    await db.exec("RESET ROLE");
  }
}
async function rpc(
  uid: string | null,
  name: string,
  args: unknown[],
  role: "anon" | "authenticated" = "authenticated",
) {
  const casts = args.map((value, i) =>
    value !== null && typeof value === "object" ? `$${i + 1}::jsonb` : `$${i + 1}`,
  );
  const outcome = await as(
    uid,
    uid === null ? "anon" : role,
    `SELECT public.${name}(${casts.join(",")}) AS value`,
    args.map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v)),
  );
  return {
    // Loosely shaped JSON from the database; each test asserts the parts it relies on.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    value: outcome.rows[0]?.["value"] as Record<string, any> | null | undefined,
    error: outcome.error,
  };
}
const snapshot = (title: string, extra: Record<string, unknown> = {}) => ({
  version: 1,
  title,
  h1: title,
  summary: "Summary",
  authorName: "Yaarzo Team",
  seo: {
    metaTitle: title,
    metaDescription: "Description",
    canonicalUrl: "",
    noindex: false,
    ogTitle: "",
    ogDescription: "",
  },
  primaryCta: { label: "", href: "" },
  blocks: [{ id: "b1", type: "paragraph", text: "Body" }],
  media: [],
  relations: [],
  ...extra,
});
const unique = (prefix: string) => `${prefix}-${(counter += 1)}`;

async function create(slug: string, type = "blog_post", snap = snapshot(slug)) {
  const result = await rpc(ADMIN, "seo_create_content", [
    type,
    slug,
    "en",
    "IN",
    null,
    snap,
    "first",
  ]);
  if (!result.value) throw new Error(result.error ?? "create failed");
  return result.value as {
    contentId: string;
    revisionId: string;
    checksum: string;
    revisionNumber: number;
  };
}
async function publish(slug: string, type = "blog_post", snap = snapshot(slug)) {
  const created = await create(slug, type, snap);
  await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
  await rpc(ADMIN, "seo_record_approval", [
    created.contentId,
    created.revisionId,
    "approved",
    "ok",
  ]);
  const published = await rpc(ADMIN, "seo_publish_revision", [
    created.contentId,
    created.revisionId,
    created.checksum,
    true,
  ]);
  if (published.error) throw new Error(published.error);
  return created;
}
async function addMedia(alt = "A group of friends chatting") {
  const id = crypto.randomUUID();
  const result = await rpc(ADMIN, "seo_record_media", [
    id,
    `media/${id}/original.jpg`,
    `media/${id}/image.webp`,
    null,
    "image/jpeg",
    1000,
    800,
    600,
    alt,
    "",
    "",
  ]);
  if (result.error) throw new Error(result.error);
  return id;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, username text, display_name text);
    CREATE TABLE public.test_roles(user_id uuid, role public.app_role);
    CREATE FUNCTION public.current_user_has_role(_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS(SELECT 1 FROM public.test_roles WHERE user_id=auth.uid() AND role=_role) $$;
    INSERT INTO public.test_roles VALUES('${ADMIN}','admin'),('${MEMBER}','user');
    INSERT INTO public.profiles VALUES('${ADMIN}','root','Root Admin');`);
  const directory = path.resolve(process.cwd(), "supabase/migrations");
  const files = readdirSync(directory)
    .sort()
    .filter((file) => readFileSync(path.join(directory, file), "utf8").includes(MARKER));
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) await db.exec(readFileSync(path.join(directory, file), "utf8"));
}, 120_000);
afterAll(async () => await db.close());

describe("SEO CMS database rules (embedded PostgreSQL, applied migration)", () => {
  it("rejects duplicate, reserved and malformed slugs", async () => {
    const slug = unique("dup");
    await create(slug);
    expect(
      (
        await rpc(ADMIN, "seo_create_content", [
          "landing_page",
          slug.toUpperCase(),
          "en",
          null,
          null,
          snapshot("x"),
          "",
        ])
      ).error,
    ).toMatch("seo_slug_taken");
    for (const reserved of ["admin", "blog", "api", "chatroom", "reset-password"])
      expect(
        (
          await rpc(ADMIN, "seo_create_content", [
            "landing_page",
            reserved,
            "en",
            null,
            null,
            snapshot("x"),
            "",
          ])
        ).error,
      ).toMatch("seo_slug_reserved");
    for (const bad of ["a", "has space", "double--hyphen", "-edge", "under_score"])
      expect(
        (
          await rpc(ADMIN, "seo_create_content", [
            "landing_page",
            bad,
            "en",
            null,
            null,
            snapshot("x"),
            "",
          ])
        ).error,
      ).toMatch("seo_slug_invalid");
    expect(
      (
        await as(
          null,
          "postgres",
          `INSERT INTO seo_contents(content_type,slug,language_code,created_by,updated_by) VALUES('blog_post','admin','en','${ADMIN}','${ADMIN}')`,
        )
      ).error,
    ).toMatch("seo_contents_slug_not_reserved");
  });

  it("rejects invalid content types and statuses", async () => {
    expect(
      (
        await rpc(ADMIN, "seo_create_content", [
          "newsletter",
          unique("type"),
          "en",
          null,
          null,
          snapshot("x"),
          "",
        ])
      ).error,
    ).toMatch("seo_content_type_invalid");
    const created = await create(unique("status"));
    expect(
      (
        await as(null, "postgres", "UPDATE seo_contents SET status='live' WHERE id=$1", [
          created.contentId,
        ])
      ).error,
    ).toMatch("seo_contents_status_check");
    expect(
      (
        await as(
          null,
          "postgres",
          "UPDATE seo_contents SET content_type='landing_page' WHERE id=$1",
          [created.contentId],
        )
      ).error,
    ).toMatch("seo_content_type_immutable");
  });

  it("rejects published content without a revision and revisions owned by other content", async () => {
    const a = await create(unique("pub-a"));
    const b = await create(unique("pub-b"));
    expect(
      (
        await as(
          null,
          "postgres",
          "UPDATE seo_contents SET status='published', original_published_at=now(), last_meaningful_update_at=now() WHERE id=$1",
          [a.contentId],
        )
      ).error,
    ).toMatch("seo_contents_published_has_revision");
    expect(
      (
        await as(
          null,
          "postgres",
          "UPDATE seo_contents SET status='published', published_revision_id=$2, original_published_at=now(), last_meaningful_update_at=now() WHERE id=$1",
          [a.contentId, b.revisionId],
        )
      ).error,
    ).toMatch("seo_contents_published_revision_fk");
    expect(
      (
        await as(
          null,
          "postgres",
          "UPDATE seo_contents SET status='in_review', review_revision_id=$2 WHERE id=$1",
          [a.contentId, b.revisionId],
        )
      ).error,
    ).toMatch("seo_contents_review_revision_fk");
  });

  it("rejects duplicate revision numbers and never lets a revision, approval or history row change", async () => {
    const created = await publish(unique("immutable"));
    const insert = await as(
      null,
      "postgres",
      `INSERT INTO seo_content_revisions(content_id,revision_number,snapshot,checksum,created_by) SELECT content_id,1,snapshot,checksum,created_by FROM seo_content_revisions WHERE id=$1`,
      [created.revisionId],
    );
    expect(insert.error).toMatch("seo_content_revisions_number_key");
    for (const table of [
      "seo_content_revisions",
      "seo_content_approvals",
      "seo_publishing_history",
    ]) {
      expect(
        (
          await as(null, "postgres", `UPDATE ${table} SET created_at=now() WHERE content_id=$1`, [
            created.contentId,
          ])
        ).error,
      ).toMatch("seo_immutable_record");
      expect(
        (
          await as(null, "postgres", `DELETE FROM ${table} WHERE content_id=$1`, [
            created.contentId,
          ])
        ).error,
      ).toMatch("seo_immutable_record");
      expect((await as(null, "postgres", `TRUNCATE ${table} CASCADE`)).error).toMatch(
        "seo_immutable_record",
      );
    }
    const forged = await as(
      null,
      "postgres",
      `INSERT INTO seo_content_revisions(content_id,revision_number,snapshot,checksum,created_by) VALUES($1,99,$2::jsonb,$3,'${ADMIN}')`,
      [created.contentId, JSON.stringify(snapshot("forged")), "0".repeat(64)],
    );
    expect(forged.error).toMatch("seo_content_revisions_checksum_matches");
  });

  it("only lets administrators record approvals", async () => {
    const created = await create(unique("approve"));
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    expect(
      (
        await rpc(MEMBER, "seo_record_approval", [
          created.contentId,
          created.revisionId,
          "approved",
          "ok",
        ])
      ).error,
    ).toMatch("seo_admin_required");
    expect(
      (
        await rpc(null, "seo_record_approval", [
          created.contentId,
          created.revisionId,
          "approved",
          "ok",
        ])
      ).error,
    ).toMatch("permission denied");
    expect(
      (await rpc(MEMBER, "seo_submit_revision", [created.contentId, created.revisionId])).error,
    ).toMatch("seo_admin_required");
    expect(
      (
        await rpc(MEMBER, "seo_publish_revision", [
          created.contentId,
          created.revisionId,
          created.checksum,
          true,
        ])
      ).error,
    ).toMatch("seo_admin_required");
    const count = await as(
      null,
      "postgres",
      "SELECT count(*)::int AS n FROM seo_content_approvals WHERE content_id=$1",
      [created.contentId],
    );
    expect(count.rows[0]?.["n"]).toBe(0);
  });

  it("refuses to publish without submission, without approval, or with a wrong checksum", async () => {
    const created = await create(unique("gate"));
    const args = [created.contentId, created.revisionId, created.checksum, true];
    expect((await rpc(ADMIN, "seo_publish_revision", args)).error).toMatch("seo_not_in_review");
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    expect((await rpc(ADMIN, "seo_publish_revision", args)).error).toMatch("seo_not_approved");
    expect(
      (
        await rpc(ADMIN, "seo_record_approval", [
          created.contentId,
          created.revisionId,
          "rejected",
          "",
        ])
      ).error,
    ).toMatch("seo_notes_required");
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "approved",
      "ok",
    ]);
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          created.revisionId,
          "f".repeat(64),
          true,
        ])
      ).error,
    ).toMatch("seo_checksum_mismatch");
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "revoked",
      "changed my mind",
    ]);
    expect((await rpc(ADMIN, "seo_publish_revision", args)).error).toMatch("seo_not_approved");
    const status = await as(null, "postgres", "SELECT status FROM seo_contents WHERE id=$1", [
      created.contentId,
    ]);
    expect(status.rows[0]?.["status"]).toBe("in_review");
  });

  it("never lets an approval of one revision publish a newer or an older one", async () => {
    const created = await create(unique("stale"));
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "approved",
      "ok",
    ]);
    const second = await rpc(ADMIN, "seo_save_revision", [
      created.contentId,
      1,
      snapshot("Edited after approval"),
      "edit",
    ]);
    expect(second.value?.["revisionNumber"]).toBe(2);
    const state = await as(
      null,
      "postgres",
      "SELECT status, review_revision_id FROM seo_contents WHERE id=$1",
      [created.contentId],
    );
    expect(state.rows[0]).toEqual({ status: "draft", review_revision_id: null });
    // The approved revision is no longer the one in review, and the new one was never approved.
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          created.revisionId,
          created.checksum,
          true,
        ])
      ).error,
    ).toMatch("seo_not_in_review");
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          second.value?.["revisionId"],
          second.value?.["checksum"],
          true,
        ])
      ).error,
    ).toMatch("seo_not_in_review");
    expect(
      (await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId])).error,
    ).toMatch("seo_revision_not_latest");
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, second.value?.["revisionId"]]);
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          second.value?.["revisionId"],
          second.value?.["checksum"],
          true,
        ])
      ).error,
    ).toMatch("seo_not_approved");
    expect(
      (
        await rpc(ADMIN, "seo_record_approval", [
          created.contentId,
          created.revisionId,
          "approved",
          "ok",
        ])
      ).error,
    ).toMatch("seo_revision_not_in_review");
  });

  it("rejects a save based on an out-of-date revision and a save with no changes", async () => {
    const created = await create(unique("concurrent"));
    expect(
      (await rpc(ADMIN, "seo_save_revision", [created.contentId, 1, snapshot("Writer one"), ""]))
        .error,
    ).toBeNull();
    expect(
      (await rpc(ADMIN, "seo_save_revision", [created.contentId, 1, snapshot("Writer two"), ""]))
        .error,
    ).toMatch("seo_stale_revision");
    expect(
      (await rpc(ADMIN, "seo_save_revision", [created.contentId, 2, snapshot("Writer one"), ""]))
        .error,
    ).toMatch("seo_no_changes");
  });

  it("hides drafts and pages in review from visitors but serves published pages", async () => {
    const draft = unique("draft");
    const created = await create(draft);
    expect((await rpc(null, "seo_get_public_content", [draft, "blog_post"])).value).toBeNull();
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    expect((await rpc(null, "seo_get_public_content", [draft, "blog_post"])).value).toBeNull();
    expect((await rpc(MEMBER, "seo_get_public_content", [draft, "blog_post"])).value).toBeNull();
    const live = unique("live");
    await publish(live);
    const page = await rpc(null, "seo_get_public_content", [live, "blog_post"]);
    expect(page.value?.["slug"]).toBe(live);
    expect(page.value?.["document"]?.title).toBe(live);
    expect(page.value).not.toHaveProperty("createdBy");
    // A blog post is not served at the landing-page address.
    expect((await rpc(null, "seo_get_public_content", [live, "landing_page"])).value).toBeNull();
    const list = await rpc(null, "seo_list_public_content", ["blog_post", null, 0]);
    const slugs = (list.value?.["rows"] as Array<{ slug: string }>).map((row) => row.slug);
    expect(slugs).toContain(live);
    expect(slugs).not.toContain(draft);
  });

  it("denies visitors and ordinary members every table and every admin function", async () => {
    await publish(unique("private"));
    for (const table of [
      "seo_contents",
      "seo_content_revisions",
      "seo_content_approvals",
      "seo_publishing_history",
      "seo_media",
      "seo_content_media",
      "seo_content_relations",
      "seo_categories",
    ]) {
      expect((await as(null, "anon", `SELECT * FROM ${table}`)).error).toMatch("permission denied");
      const member = await as(MEMBER, "authenticated", `SELECT count(*)::int AS n FROM ${table}`);
      expect(member.rows[0]?.["n"]).toBe(0);
    }
    expect(
      (await as(ADMIN, "authenticated", "SELECT count(*)::int AS n FROM seo_contents")).rows[0]?.[
        "n"
      ],
    ).toBeGreaterThan(0);
    for (const name of [
      "seo_admin_dashboard",
      "seo_admin_approval_queue",
      "seo_admin_list_categories",
      "seo_admin_validation_context",
    ]) {
      expect((await rpc(MEMBER, name, [])).error).toMatch("seo_admin_required");
      expect((await rpc(null, name, [])).error).toMatch("permission denied");
    }
    expect((await rpc(ADMIN, "seo_private_require_admin", [])).error).toMatch("permission denied");
  });

  it("denies direct writes from the browser, even for an administrator", async () => {
    const created = await create(unique("direct"));
    for (const role of ["anon", "authenticated"] as const) {
      const uid = role === "anon" ? null : ADMIN;
      expect(
        (await as(uid, role, "INSERT INTO seo_categories(name,slug) VALUES('Direct','direct')"))
          .error,
      ).toMatch("permission denied");
      expect(
        (
          await as(uid, role, "UPDATE seo_contents SET status='published' WHERE id=$1", [
            created.contentId,
          ])
        ).error,
      ).toMatch("permission denied");
      expect(
        (await as(uid, role, "DELETE FROM seo_contents WHERE id=$1", [created.contentId])).error,
      ).toMatch("permission denied");
      expect(
        (
          await as(
            uid,
            role,
            `INSERT INTO seo_content_approvals(content_id,revision_id,decision,approver_id) VALUES($1,$2,'approved','${ADMIN}')`,
            [created.contentId, created.revisionId],
          )
        ).error,
      ).toMatch("permission denied");
      expect((await as(uid, role, "UPDATE seo_media SET status='published'")).error).toMatch(
        "permission denied",
      );
    }
  });

  it("keeps staged images private and only publishes them with an approved revision", async () => {
    const mediaId = await addMedia();
    const slug = unique("media");
    const snap = snapshot(slug, {
      media: [{ mediaId, role: "hero", position: 0, altOverride: "", decorative: false }],
    });
    const created = await create(slug, "blog_post", snap);
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    // Not approved: the check that precedes copying files to the published bucket fails.
    expect(
      (
        await rpc(ADMIN, "seo_publish_check", [
          created.contentId,
          created.revisionId,
          created.checksum,
        ])
      ).error,
    ).toMatch("seo_not_approved");
    expect(
      (
        await rpc(MEMBER, "seo_publish_check", [
          created.contentId,
          created.revisionId,
          created.checksum,
        ])
      ).error,
    ).toMatch("seo_admin_required");
    expect(
      (await as(null, "postgres", "SELECT status FROM seo_media WHERE id=$1", [mediaId])).rows[0]?.[
        "status"
      ],
    ).toBe("staged");
    expect((await rpc(null, "seo_private_public_media", [snap, null])).error).toMatch(
      "permission denied",
    );
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "approved",
      "ok",
    ]);
    const check = await rpc(ADMIN, "seo_publish_check", [
      created.contentId,
      created.revisionId,
      created.checksum,
    ]);
    expect(check.value?.["media"]).toHaveLength(1);
    await rpc(ADMIN, "seo_publish_revision", [
      created.contentId,
      created.revisionId,
      created.checksum,
      true,
    ]);
    expect(
      (await as(null, "postgres", "SELECT status FROM seo_media WHERE id=$1", [mediaId])).rows[0]?.[
        "status"
      ],
    ).toBe("published");
    const page = await rpc(null, "seo_get_public_content", [slug, "blog_post"]);
    expect(page.value?.["media"][0]).toMatchObject({
      id: mediaId,
      role: "hero",
      alt: "A group of friends chatting",
    });
    expect(JSON.stringify(page.value)).not.toContain("original.jpg");
    expect((await rpc(ADMIN, "seo_set_media_archived", [mediaId, true])).error).toMatch(
      "seo_media_in_use",
    );
    // Unpublishing returns the image to staged and reports its public copies for removal.
    const result = await rpc(ADMIN, "seo_unpublish_content", [
      created.contentId,
      "unpublish",
      "test",
    ]);
    expect(result.value?.["demotedMedia"]).toEqual([
      { id: mediaId, webpPath: `media/${mediaId}/image.webp`, avifPath: null },
    ]);
  });

  it("authorizes public media only while its exact revision is published", async () => {
    const mediaId = await addMedia();
    const slug = unique("media-access");
    const snap = snapshot(slug, {
      media: [{ mediaId, role: "hero", position: 0, altOverride: "", decorative: false }],
    });
    const created = await create(slug, "landing_page", snap);
    const authorized = (variant = "webp") =>
      as(
        ADMIN,
        "service_role",
        "SELECT public.seo_private_public_media_authorized($1,$2) AS allowed",
        [mediaId, variant],
      );

    expect((await authorized()).rows[0]?.["allowed"]).toBe(false);
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "approved",
      "ok",
    ]);
    expect((await authorized()).rows[0]?.["allowed"]).toBe(false);
    await rpc(ADMIN, "seo_publish_revision", [
      created.contentId,
      created.revisionId,
      created.checksum,
      true,
    ]);
    expect((await authorized()).rows[0]?.["allowed"]).toBe(true);
    expect((await authorized("avif")).rows[0]?.["allowed"]).toBe(false);
    expect((await authorized("original")).rows[0]?.["allowed"]).toBe(false);
    expect(
      (
        await as(null, "anon", "SELECT public.seo_private_public_media_authorized($1,'webp')", [
          mediaId,
        ])
      ).error,
    ).toMatch("permission denied");
    expect(
      (
        await as(
          MEMBER,
          "authenticated",
          "SELECT public.seo_private_public_media_authorized($1,'webp')",
          [mediaId],
        )
      ).error,
    ).toMatch("permission denied");
    await rpc(ADMIN, "seo_unpublish_content", [created.contentId, "unpublish", "test"]);
    expect((await authorized()).rows[0]?.["allowed"]).toBe(false);
  });

  it("supports rejection, resubmission and rollback without publishing test content", async () => {
    const slug = unique("workflow");
    const first = await create(slug, "landing_page", snapshot("First version"));
    const second = await rpc(ADMIN, "seo_save_revision", [
      first.contentId,
      1,
      snapshot("Second version"),
      "second revision",
    ]);
    expect(second.value?.["revisionNumber"]).toBe(2);
    let detail = await rpc(ADMIN, "seo_admin_get_content", [first.contentId]);
    expect(detail.value?.["revisions"]).toHaveLength(2);
    const firstHistory = await rpc(ADMIN, "seo_admin_get_revision", [first.revisionId]);
    const secondHistory = await rpc(ADMIN, "seo_admin_get_revision", [
      second.value?.["revisionId"],
    ]);
    expect(firstHistory.value?.["snapshot"]).toMatchObject({ title: "First version" });
    expect(secondHistory.value?.["snapshot"]).toMatchObject({ title: "Second version" });

    await rpc(ADMIN, "seo_submit_revision", [first.contentId, second.value?.["revisionId"]]);
    await rpc(ADMIN, "seo_record_approval", [
      first.contentId,
      second.value?.["revisionId"],
      "rejected",
      "Needs revision",
    ]);
    expect(
      (await as(null, "postgres", "SELECT status FROM seo_contents WHERE id=$1", [first.contentId]))
        .rows[0]?.["status"],
    ).toBe("draft");
    detail = await rpc(ADMIN, "seo_admin_get_content", [first.contentId]);
    expect(detail.value?.["approvals"]).toContainEqual(
      expect.objectContaining({
        revisionId: second.value?.["revisionId"],
        decision: "rejected",
        notes: "Needs revision",
      }),
    );

    await rpc(ADMIN, "seo_submit_revision", [first.contentId, second.value?.["revisionId"]]);
    await rpc(ADMIN, "seo_record_approval", [
      first.contentId,
      second.value?.["revisionId"],
      "approved",
      "Approved exact second revision",
    ]);
    const third = await rpc(ADMIN, "seo_save_revision", [
      first.contentId,
      2,
      snapshot("Third version"),
      "edit after approval",
    ]);
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          first.contentId,
          third.value?.["revisionId"],
          third.value?.["checksum"],
          true,
        ])
      ).error,
    ).toMatch("seo_not_in_review");

    const rolled = await rpc(ADMIN, "seo_rollback_content", [first.contentId, first.revisionId, 3]);
    expect(rolled.value?.["revisionNumber"]).toBe(4);
    detail = await rpc(ADMIN, "seo_admin_get_content", [first.contentId]);
    expect(detail.value?.["content"]).toMatchObject({ status: "draft", reviewRevisionId: null });
    expect(detail.value?.["revisions"]).toHaveLength(4);
    expect(detail.value?.["history"].at(-1)).toMatchObject({ action: "rollback" });
    expect((await rpc(null, "seo_get_public_content", [slug, "landing_page"])).value).toBeNull();
  });

  it("requires a description for meaningful images and allows decorative ones without", async () => {
    const mediaId = await addMedia("");
    const meaningful = await create(
      unique("alt"),
      "blog_post",
      snapshot("alt", {
        media: [{ mediaId, role: "hero", position: 0, altOverride: "", decorative: false }],
      }),
    );
    expect(
      (await rpc(ADMIN, "seo_submit_revision", [meaningful.contentId, meaningful.revisionId]))
        .error,
    ).toMatch("seo_media_alt_missing");
    const decorative = await create(
      unique("decorative"),
      "blog_post",
      snapshot("decorative", {
        media: [{ mediaId, role: "hero", position: 0, altOverride: "", decorative: true }],
      }),
    );
    expect(
      (await rpc(ADMIN, "seo_submit_revision", [decorative.contentId, decorative.revisionId]))
        .error,
    ).toBeNull();
    const saved = await as(
      null,
      "postgres",
      "SELECT role, decorative, alt_override FROM seo_content_media WHERE content_id=$1",
      [decorative.contentId],
    );
    expect(saved.rows).toEqual([{ role: "hero", decorative: true, alt_override: "" }]);
  });

  it("creates a new revision on rollback and requires a fresh approval", async () => {
    const slug = unique("rollback");
    const created = await publish(slug);
    const second = await rpc(ADMIN, "seo_save_revision", [
      created.contentId,
      1,
      snapshot("Second version"),
      "edit",
    ]);
    const rolled = await rpc(ADMIN, "seo_rollback_content", [
      created.contentId,
      created.revisionId,
      2,
    ]);
    expect(rolled.value).toMatchObject({ revisionNumber: 3, checksum: created.checksum });
    expect(rolled.value?.["revisionId"]).not.toBe(created.revisionId);
    expect(second.value?.["revisionId"]).not.toBe(rolled.value?.["revisionId"]);
    const state = await as(
      null,
      "postgres",
      "SELECT status, published_revision_id, review_revision_id FROM seo_contents WHERE id=$1",
      [created.contentId],
    );
    expect(state.rows[0]).toEqual({
      status: "published",
      published_revision_id: created.revisionId,
      review_revision_id: null,
    });
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          rolled.value?.["revisionId"],
          created.checksum,
          false,
        ])
      ).error,
    ).toMatch("seo_not_in_review");
    const history = await as(
      null,
      "postgres",
      "SELECT action, revision_id FROM seo_publishing_history WHERE content_id=$1 ORDER BY seq",
      [created.contentId],
    );
    expect(history.rows).toEqual([
      { action: "publish", revision_id: created.revisionId },
      { action: "rollback", revision_id: rolled.value?.["revisionId"] },
    ]);
  });

  it("keeps content when its category is switched off, and refuses to delete a category in use", async () => {
    const category = await rpc(ADMIN, "seo_save_category", [
      null,
      "Friendship",
      unique("friendship"),
      "",
      null,
      true,
    ]);
    const categoryId = category.value?.["id"] as string;
    const created = await create(unique("categorised"));
    await rpc(ADMIN, "seo_update_content_settings", [
      created.contentId,
      (await as(null, "postgres", "SELECT slug FROM seo_contents WHERE id=$1", [created.contentId]))
        .rows[0]?.["slug"],
      "en",
      "IN",
      categoryId,
    ]);
    expect((await rpc(ADMIN, "seo_delete_category", [categoryId])).error).toMatch(
      "seo_category_in_use",
    );
    expect(
      (await as(null, "postgres", "DELETE FROM seo_categories WHERE id=$1", [categoryId])).error,
    ).toMatch("seo_contents_category_id_fkey");
    await rpc(ADMIN, "seo_save_category", [
      categoryId,
      "Friendship",
      category.value?.["slug"],
      "",
      null,
      false,
    ]);
    expect(
      (
        await as(null, "postgres", "SELECT count(*)::int AS n FROM seo_contents WHERE id=$1", [
          created.contentId,
        ])
      ).rows[0]?.["n"],
    ).toBe(1);
    await rpc(ADMIN, "seo_submit_revision", [created.contentId, created.revisionId]);
    await rpc(ADMIN, "seo_record_approval", [
      created.contentId,
      created.revisionId,
      "approved",
      "ok",
    ]);
    expect(
      (
        await rpc(ADMIN, "seo_publish_revision", [
          created.contentId,
          created.revisionId,
          created.checksum,
          true,
        ])
      ).error,
    ).toMatch("seo_category_disabled");
  });

  it("prevents a category from becoming its own ancestor", async () => {
    const top = await rpc(ADMIN, "seo_save_category", [null, "Top", unique("top"), "", null, true]);
    const child = await rpc(ADMIN, "seo_save_category", [
      null,
      "Child",
      unique("child"),
      "",
      top.value?.["id"],
      true,
    ]);
    expect(
      (
        await rpc(ADMIN, "seo_save_category", [
          top.value?.["id"],
          "Top",
          top.value?.["slug"],
          "",
          top.value?.["id"],
          true,
        ])
      ).error,
    ).toMatch("seo_category_cycle");
    expect(
      (
        await rpc(ADMIN, "seo_save_category", [
          top.value?.["id"],
          "Top",
          top.value?.["slug"],
          "",
          child.value?.["id"],
          true,
        ])
      ).error,
    ).toMatch("seo_category_cycle");
    expect(
      (await rpc(ADMIN, "seo_save_category", [null, "Other", top.value?.["slug"], "", null, true]))
        .error,
    ).toMatch("seo_slug_taken");
  });

  it("locks the slug after the first publication, even after unpublishing", async () => {
    const slug = unique("locked");
    const draft = await create(slug);
    const renamed = unique("renamed");
    expect(
      (
        await rpc(ADMIN, "seo_update_content_settings", [
          draft.contentId,
          renamed,
          "en",
          "IN",
          null,
        ])
      ).error,
    ).toBeNull();
    await rpc(ADMIN, "seo_submit_revision", [draft.contentId, draft.revisionId]);
    await rpc(ADMIN, "seo_record_approval", [draft.contentId, draft.revisionId, "approved", "ok"]);
    await rpc(ADMIN, "seo_publish_revision", [
      draft.contentId,
      draft.revisionId,
      draft.checksum,
      true,
    ]);
    expect(
      (
        await rpc(ADMIN, "seo_update_content_settings", [
          draft.contentId,
          unique("again"),
          "en",
          "IN",
          null,
        ])
      ).error,
    ).toMatch("seo_published_slug_immutable");
    expect(
      (
        await as(null, "postgres", "UPDATE seo_contents SET slug='forced-change' WHERE id=$1", [
          draft.contentId,
        ])
      ).error,
    ).toMatch("seo_published_slug_immutable");
    expect(
      (
        await rpc(ADMIN, "seo_update_content_settings", [
          draft.contentId,
          renamed,
          "hi",
          "IN",
          null,
        ])
      ).error,
    ).toMatch("seo_published_locale_locked");
    await rpc(ADMIN, "seo_unpublish_content", [draft.contentId, "unpublish", ""]);
    expect(
      (
        await rpc(ADMIN, "seo_update_content_settings", [
          draft.contentId,
          unique("after"),
          "en",
          "IN",
          null,
        ])
      ).error,
    ).toMatch("seo_published_slug_immutable");
  });

  it("removes unpublished and archived pages from rendering and from the sitemap", async () => {
    const slug = unique("gone");
    const created = await publish(slug);
    const listed = async () =>
      ((await rpc(null, "seo_public_sitemap", [])).value as unknown as Array<{ slug: string }>).map(
        (row) => row.slug,
      );
    expect(await listed()).toContain(slug);
    await rpc(ADMIN, "seo_unpublish_content", [created.contentId, "unpublish", "outdated"]);
    expect((await rpc(null, "seo_get_public_content", [slug, "blog_post"])).value).toBeNull();
    expect(await listed()).not.toContain(slug);
    const archived = unique("archived");
    const other = await publish(archived);
    await rpc(ADMIN, "seo_unpublish_content", [other.contentId, "archive", ""]);
    expect((await rpc(null, "seo_get_public_content", [archived, "blog_post"])).value).toBeNull();
    expect(await listed()).not.toContain(archived);
    expect(
      (await rpc(ADMIN, "seo_save_revision", [other.contentId, 1, snapshot("Edit archived"), ""]))
        .error,
    ).toMatch("seo_content_archived");
    await rpc(ADMIN, "seo_restore_content", [other.contentId]);
    expect((await rpc(null, "seo_get_public_content", [archived, "blog_post"])).value).toBeNull();
    const history = await as(
      null,
      "postgres",
      "SELECT action, previous_status, new_status, actor_id FROM seo_publishing_history WHERE content_id=$1 ORDER BY seq",
      [other.contentId],
    );
    expect(history.rows).toEqual([
      { action: "publish", previous_status: "in_review", new_status: "published", actor_id: ADMIN },
      { action: "archive", previous_status: "published", new_status: "archived", actor_id: ADMIN },
      { action: "restore", previous_status: "archived", new_status: "draft", actor_id: ADMIN },
    ]);
  });

  it("serves a published noindex page but leaves it out of the sitemap", async () => {
    const slug = unique("noindex");
    const base = snapshot(slug);
    await publish(slug, "landing_page", { ...base, seo: { ...base.seo, noindex: true } });
    const page = await rpc(null, "seo_get_public_content", [slug, "landing_page"]);
    expect(page.value?.["document"]?.seo?.noindex).toBe(true);
    const sitemap = (await rpc(null, "seo_public_sitemap", [])).value as unknown as Array<{
      slug: string;
    }>;
    expect(sitemap.map((row) => row.slug)).not.toContain(slug);
  });

  it("shows a relation to visitors only when both pages are published", async () => {
    const target = await create(unique("target"), "blog_post");
    const sourceSlug = unique("source");
    const source = await publish(
      sourceSlug,
      "landing_page",
      snapshot(sourceSlug, {
        relations: [
          {
            targetContentId: target.contentId,
            relationType: "related",
            anchorText: "",
            position: 0,
          },
        ],
      }),
    );
    expect(
      (await rpc(null, "seo_get_public_content", [sourceSlug, "landing_page"])).value?.["links"],
    ).toEqual([]);
    await rpc(ADMIN, "seo_submit_revision", [target.contentId, target.revisionId]);
    await rpc(ADMIN, "seo_record_approval", [
      target.contentId,
      target.revisionId,
      "approved",
      "ok",
    ]);
    await rpc(ADMIN, "seo_publish_revision", [
      target.contentId,
      target.revisionId,
      target.checksum,
      true,
    ]);
    const links = (await rpc(null, "seo_get_public_content", [sourceSlug, "landing_page"])).value?.[
      "links"
    ];
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      id: target.contentId,
      relationType: "related",
      contentType: "blog_post",
    });
    expect(
      (
        await rpc(ADMIN, "seo_save_revision", [
          source.contentId,
          1,
          snapshot("self", {
            relations: [
              {
                targetContentId: source.contentId,
                relationType: "related",
                anchorText: "",
                position: 0,
              },
            ],
          }),
          "",
        ])
      ).error,
    ).toMatch("seo_relation_target_invalid");
    expect(
      (
        await as(
          null,
          "postgres",
          "INSERT INTO seo_content_relations(source_content_id,target_content_id,relation_type,anchor_text) VALUES($1,$2,'contextual','here')",
          [target.contentId, source.contentId],
        )
      ).error,
    ).toMatch("seo_content_relations_anchor");
    expect(
      (
        await as(
          null,
          "postgres",
          "INSERT INTO seo_content_relations(source_content_id,target_content_id,relation_type) VALUES($1,$2,'related')",
          [source.contentId, target.contentId],
        )
      ).error,
    ).toMatch("seo_content_relations_unique");
  });

  it("keeps the first publication date and only moves the update date for substantive changes", async () => {
    const slug = unique("dates");
    const created = await publish(slug);
    const before = (
      await as(
        null,
        "postgres",
        "SELECT original_published_at AS o, last_meaningful_update_at AS m FROM seo_contents WHERE id=$1",
        [created.contentId],
      )
    ).rows[0];
    const republish = async (expected: number, title: string, meaningful: boolean) => {
      const next = await rpc(ADMIN, "seo_save_revision", [
        created.contentId,
        expected,
        snapshot(title),
        "",
      ]);
      await rpc(ADMIN, "seo_submit_revision", [created.contentId, next.value?.["revisionId"]]);
      // The page stays public with its published revision while the update is in review.
      expect(
        (await rpc(null, "seo_get_public_content", [slug, "blog_post"])).value?.["document"]?.title,
      ).not.toBe(title);
      await rpc(ADMIN, "seo_record_approval", [
        created.contentId,
        next.value?.["revisionId"],
        "approved",
        "ok",
      ]);
      const done = await rpc(ADMIN, "seo_publish_revision", [
        created.contentId,
        next.value?.["revisionId"],
        next.value?.["checksum"],
        meaningful,
      ]);
      expect(done.error).toBeNull();
      return (
        await as(
          null,
          "postgres",
          "SELECT original_published_at AS o, last_meaningful_update_at AS m FROM seo_contents WHERE id=$1",
          [created.contentId],
        )
      ).rows[0];
    };
    const minor = await republish(1, "Typo fixed", false);
    expect(minor).toEqual(before);
    const major = await republish(2, "Rewritten", true);
    expect(major?.["o"]).toEqual(before?.["o"]);
    expect((major?.["m"] as Date).getTime()).toBeGreaterThan((before?.["m"] as Date).getTime());
    expect(
      (await rpc(null, "seo_get_public_content", [slug, "blog_post"])).value?.["document"]?.title,
    ).toBe("Rewritten");
  });
});
