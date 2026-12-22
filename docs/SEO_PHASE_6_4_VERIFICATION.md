# SEO CMS Phase 6.4 — repository, security and verification report

Date: 2026-12-22

## Verdict

The anonymous database and public-route checks pass, the media endpoint now fails closed unless the database ties an optimized image to the exact published revision, the complete regression suite passes, and the production build succeeds.

Production readiness is **not claimed**. No real administrator session is available for this user-managed Supabase project, so live signed-in administrator and non-administrator requests, real browser conversion/upload, and an anonymous successful download of a genuinely published image remain unverified. No page or blog post was published.

## 1. Repository and branch

- Local branch: `main`.
- Configured remotes are Lovable-internal bundle and storage remotes; neither is a GitHub remote.
- The expected repository `boobubble/project-revival` therefore cannot be confirmed from this checkout. Local commits must not be assumed to reach that repository.
- The platform imported an external repository push during verification. That event does not identify the repository or prove which branch received it.
- No Git remote, branch, DNS, deployment or domain setting was changed.

## 2. Authorization and live database checks

### Live anonymous checks: 68/68 passed

- All eight SEO tables refused anonymous read, insert, update and delete attempts.
- All 26 administrator functions refused anonymous execution.
- The private public-media authorization function refuses anonymous and authenticated direct execution.
- The three intended public functions returned safe empty results: public content, public list and public sitemap.
- Both SEO buckets refused anonymous uploads and direct downloads. Anonymous bucket listing returned no objects.
- Live table grants allow browser roles only the intended table reads, with administrator-only row policies; browser write grants are absent.
- The final live catalogue check found zero contents, revisions, approvals, media rows and publishing-history rows.

### Signed-in roles and fail-closed behavior

The disposable-database suite executes the staged SQL with separate administrator, ordinary member, anonymous and service-role identities. It verifies member and anonymous denial for every table and administrator function, administrator-only approval, immutable revisions and approvals, cross-content revision refusal, stale-approval refusal, browser-write denial, staged-media restrictions and publication rules.

The application middleware rejects missing or failed authentication, and the server administrator check treats every role-lookup error or non-`true` answer as denial. Privileged clients are imported only inside server handlers after that check. Browser-supplied approval flags do not bypass the database revision, checksum, status and role checks.

These signed-in results are automated tests, not live requests from real user accounts.

## 3. Public media endpoint

`readPublishedSeoMedia` now accepts only `media/<uuid>/image.webp` or `image.avif`. Before storage is touched, a service-role-only database function must prove all of the following:

- the media row is published;
- the requested optimized variant exists;
- the media belongs to the snapshot of the revision currently published for its content; and
- the content is currently published.

Authorization errors return no object. Originals, malformed UUIDs, path traversal, PNG/JPEG originals and missing AVIF variants are rejected. Missing objects return a plain 404 with `Cache-Control: no-store`; successful responses retain their image content type and bounded public caching.

Actual anonymous HTTP checks passed for malformed paths, originals, absent variants and temporary orphan objects in both buckets. The temporary objects were invisible to anonymous storage calls and the public route, and were removed afterwards. Unpublishing revokes authorization in the database tests.

A real anonymous 200 response for a published image was not tested because doing so would require publishing test content, which was expressly prohibited.

## 4. Database linter: every SEO notice classified

The current linter contains 32 SEO security notices. They were inspected individually below. “Expected” is supported by the live anonymous denials, grant catalogue and role-guard tests; it is not a blanket dismissal.

The three public functions each generate both an anonymous and an authenticated notice, so the 29 table rows below represent all 32 notices.

| # | Role | Function | Classification |
|---:|---|---|---|
| 1 | authenticated | `seo_admin_approval_queue` | Expected; administrator role required. |
| 2 | authenticated | `seo_admin_dashboard` | Expected; administrator role required. |
| 3 | authenticated | `seo_admin_get_content` | Expected; administrator role required. |
| 4 | authenticated | `seo_admin_get_revision` | Expected; administrator role required. |
| 5 | authenticated | `seo_admin_latest_documents` | Expected; administrator role required. |
| 6 | authenticated | `seo_admin_list_categories` | Expected; administrator role required. |
| 7 | authenticated | `seo_admin_list_contents` | Expected; administrator role required. |
| 8 | authenticated | `seo_admin_list_media` | Expected; administrator role required. |
| 9 | authenticated | `seo_admin_review_schedule` | Expected; administrator role required. |
| 10 | authenticated | `seo_admin_validation_context` | Expected; administrator role required. |
| 11 | authenticated | `seo_complete_review` | Expected; administrator role required. |
| 12 | authenticated | `seo_create_content` | Expected; administrator role required. |
| 13 | authenticated | `seo_delete_category` | Expected; administrator role required. |
| 14 | authenticated | `seo_publish_check` | Expected; administrator role required. |
| 15 | authenticated | `seo_publish_revision` | Expected; administrator role required. |
| 16 | authenticated | `seo_record_approval` | Expected; administrator role required. |
| 17 | authenticated | `seo_record_media` | Expected; administrator role required. |
| 18 | authenticated | `seo_restore_content` | Expected; administrator role required. |
| 19 | authenticated | `seo_rollback_content` | Expected; administrator role required. |
| 20 | authenticated | `seo_save_category` | Expected; administrator role required. |
| 21 | authenticated | `seo_save_revision` | Expected; administrator role required. |
| 22 | authenticated | `seo_set_media_archived` | Expected; administrator role required. |
| 23 | authenticated | `seo_submit_revision` | Expected; administrator role required. |
| 24 | authenticated | `seo_unpublish_content` | Expected; administrator role required. |
| 25 | authenticated | `seo_update_content_settings` | Expected; administrator role required. |
| 26 | authenticated | `seo_update_media` | Expected; administrator role required. |
| 27 | anon | `seo_get_public_content` | Expected; intentionally public, published rows only. |
| 28 | anon | `seo_list_public_content` | Expected; intentionally public, published rows only. |
| 29 | anon | `seo_public_sitemap` | Expected; intentionally public, indexable published rows only. |
| 30 | authenticated | `seo_get_public_content` | Expected; same read-only public function. |
| 31 | authenticated | `seo_list_public_content` | Expected; same read-only public function. |
| 32 | authenticated | `seo_public_sitemap` | Expected; same read-only public function. |

Four SEO unindexed-foreign-key performance notices required remediation and were resolved with covering indexes on content publication/review references, approval revisions and publishing-history revisions. They are absent from the post-migration linter result.

The linter also reports 44 non-SEO security notices and 23 non-SEO performance notices in existing chat, social and authentication areas. They remain visible and unchanged; this SEO review neither ignores nor marks them fixed.

## 5. Administrator workflow

The disposable-database workflow test now covers draft creation, revision 1, editing to revision 2, revision history, submission, rejection, resubmission, exact-revision approval, a later revision being unable to use that approval, and rollback to a new revision requiring fresh approval. It confirms that the test content remains draft and publicly absent throughout.

Additional server tests cover valid private original/WebP storage and administrator preview signing, SVG refusal, publish-time media copying with rollback, unpublish demotion and fail-closed error handling. Browser conversion tests cover WebP/AVIF preparation and validation rules.

Not exercised with a real administrator: opening and using every admin screen, signing in as an ordinary member for live denial, uploading real image bytes through the live server function, browser conversion on a real device, and publishing/unpublishing a real revision. No live test content was created, so no audit-history cleanup was necessary.

## 6. Public routes and collisions

Actual HTTP and browser checks covered `/blog`, missing `/blog/$slug`, missing `/$slug`, `/sitemap.xml`, `/`, `/games`, `/chatroom`, `/account`, `/admin` and `/social/feed`.

- Empty blog renders its empty state; missing posts and pages render safe not-found pages.
- Draft, in-review, archived and non-public content return null/404 in the database and HTTP checks.
- Existing application routes still render; `/account` retains its existing sign-in redirect.
- The dynamic landing-page route reserves existing application and administrative prefixes.
- The sitemap contains only indexable destinations; the empty noindex blog is excluded until posts exist.
- Browser checks found no JavaScript page errors. Expected 404 resource responses were recorded for the intentionally missing pages.

No published, draft, in-review, archived or noindex live records were created for route testing; those states were exercised in the disposable database and metadata tests instead.

## 7. Robots, canonical and sitemap

- Canonical production origin: `https://yaarzo.com`.
- `public/robots.txt` now allows public crawling, disallows `/admin` and declares `Sitemap: https://yaarzo.com/sitemap.xml`.
- Home, games, chatroom and blog emit production canonical URLs; home, games, chatroom and blog also emit production `og:url` values.
- The sitemap lists home, chatroom and games, adds `/blog` only when posts exist, and adds only published content that is not marked noindex.
- No DNS, deployment or domain configuration was changed.

## 8. Regression results

- Full application suite: **91 files, 624 tests passed**.
- Production build: **passed**.
- Platform build/typecheck entries after the changes: **build OK**.
- SEO lint: **0 errors, 5 warnings**. The warnings are development-only Fast Refresh export warnings in existing SEO UI modules.
- Whole-project lint: **4,952 errors and 24 warnings**, predominantly legacy Prettier formatting findings outside this change. No mass reformat was performed; the nine new SEO formatting errors and three formatting errors in the touched chatroom route were fixed before the final result.

## 9. Remaining unverified operations

1. The official GitHub repository and branch named in the request cannot be confirmed from the configured remotes.
2. Live administrator and ordinary-member behavior requires real accounts on the user-managed Supabase backend.
3. Real admin-screen interaction, browser image conversion, live upload and a genuinely published media 200 response require a real administrator session and owner-approved content.
4. A successful live publish/unpublish cycle was intentionally not attempted.
5. Existing non-SEO linter findings remain for their owning modules; none were changed or dismissed by this review.
