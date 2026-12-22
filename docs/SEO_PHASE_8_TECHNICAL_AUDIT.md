# Yaarzo SEO Phase 8 — Technical SEO Audit

Measured 22 December 2026 (UTC) on `https://yaarzo.com`. Method and limits: see section 1 of
`docs/SEO_PHASE_8_BASELINE_REPORT.md`. Lab timings come from headless Chromium in a data centre and are not
Core Web Vitals field data.

## Findings

### T1 — Critical — Home page has no content in its server HTML

- **Evidence:** `GET /` as Googlebot returns 6,716 bytes, 11 words, 0 `<h1>`, 0 `<a>`; the body is the status
  text "Opening Yaarzo…". After scripts run the page has an H1 ("Free Online Chatrooms, Make Friends & Join
  Communities"), about 860 words and 18 links. Cause in code: `src/components/chat/public-entry.tsx` waits for a
  sign-in check in the browser before showing the landing page.
- **Affected:** `https://yaarzo.com/`
- **Effect:** every crawler that does not run scripts (Bing in many cases, social previews, AI crawlers) sees
  an empty page; Google must render before it sees anything, and no internal link is discoverable from raw HTML.
- **Correction:** render the landing page on the server for signed-out visitors and redirect signed-in visitors
  afterwards, so the H1, copy and links are in the first response.

### T2 — Critical — Logo image is missing on production (fixed in repository)

- **Evidence:** every page requested `/__l5e/assets-v1/…/yaarzo-glossy-logo.png` and received 404 on
  yaarzo.com. The same address answers 200 on Lovable hosting; that path is not served by Vercel.
- **Affected:** all pages.
- **Correction (done this turn):** the logo is now a file in the site itself (`/yaarzo-logo.png`, 800×330,
  171 KB). Live after the next deployment to yaarzo.com.

### T3 — High — Earlier site's addresses return 404

- **Evidence:** Search Console lists impressions for `/faisalabad-chat-room` (9), `/hyderabad-india-chat-room`
  (3), `/poetry/category/patriotism` (2), `/bengaluru-chat-room` (1), `/poetry` (1), `www…/chatroom/entry` (1),
  and names `/dating-chat-room`, `/chat-rooms-without-registration-2026`, `/find-friends` as referring pages.
  All nine answer 404 today. The sitemap Google last read (2 Sep 2026) held 82 URLs; today's holds 3.
- **Correction:** obtain the earlier URL list; map each to a permanent redirect (closest live page) or let it
  return 410. Do not redirect everything to the home page.

### T4 — High — Signed-in app screens are indexable

- **Evidence:** all 14 `/social/<section>` addresses answer 200 with no robots meta, no canonical, a templated
  description ("Yaarzo <section>: your community, activity and connections.") and two H1 elements. The home
  page links to nine of them.
- **Affected:** `/social/home`, `feed`, `trending`, `find-friends`, `friend-requests`, `profile`, `poetry`,
  `competitions`, `confessions`, `live-arena`, `leaderboard`, `notifications`, `wallet`, `communities`.
- **Correction:** add `noindex, follow` to the `/social/*` route, or build real public versions of the sections
  worth ranking (poetry, communities) and keep the rest out of the index.

### T5 — High — Google's sitemap and index records are stale

- **Evidence:** sitemap submitted 6 Aug 2026, last downloaded 2 Sep 2026, `errors: 1`, 82 submitted.
  URL inspection: `/` "Page with redirect" (crawl 3 Dec 2026); `/chatroom`, `/games` "URL is unknown to Google".
- **Correction:** resubmit `https://yaarzo.com/sitemap.xml` in Search Console after T1–T4, then inspect the three
  URLs in the Search Console interface (indexing cannot be requested through the connection).

### T6 — Medium — Temporary redirects where permanent ones are meant

- **Evidence:** `https://www.yaarzo.com/` → 307 → `https://yaarzo.com/`; `/chatroom/` and `/games/` → 307;
  `http://www.yaarzo.com/` takes two hops (308, then 307). `http://yaarzo.com/` → 308 is correct.
  Search Console still records 77 clicks on the `www` address.
- **Correction:** set the `www` domain to redirect permanently (308) in the Vercel domain settings; make the
  trailing-slash redirect permanent.

### T7 — Medium — No structured data

- **Evidence:** 0 `application/ld+json` blocks on every page checked.
- **Correction:** `Organization` and `WebSite` on the home page; `Article`/`BreadcrumbList` on blog posts when
  they exist.

### T8 — Medium — Incomplete share metadata

- **Evidence:** no `og:image` or `twitter:image` on any page. `/chatroom` and `/games` have `og:title`,
  `og:description`, `og:url` but no `twitter:title`/`twitter:description`; `/games` uses card type `summary`.
  `/account`, `/social/*` have no `og:url`.
- **Correction:** one branded share image (1200×630) on the indexable pages; complete the Twitter tags.

### T9 — Medium — Heading and thin-page issues

- **Evidence:** `/chatroom` server HTML has two H1 "Community Chat" (rendered: two "Lobby"); title "Yaarzo
  Chatroom — Community Space" and a 56-character description with no search term. `/account` redirects (307) to
  `/account?mode=signin`: 13 words, no H1, no robots meta, no canonical.
- **Correction:** one H1 on `/chatroom`; rewrite its title and description; `noindex` on `/account`.

### T10 — Medium — No trust or legal pages

- **Evidence:** `/about`, `/contact`, `/privacy`, `/terms` return 404; no such link on any page.
- **Correction:** publish them (the SEO content manager can hold them) and link them from the footer.

### T11 — Low — Case-variant duplicate

- **Evidence:** `/Games` answers 200 with the same content; canonical points to `/games`.
- **Correction:** none required; optionally redirect to lowercase.

### T12 — Low — Caching and response-time variance

- **Evidence:** every HTML response carries `cache-control: private, no-store`. Lab loads: first paint
  0.6–2.1 s, largest paint 0.6–2.1 s, layout shift 0–0.078, home page 372 KB transferred (302 KB scripts).
  One phone load of `/games` waited 10.0 s for the first byte and one of `/chatroom` did not answer in 20 s; the
  other ten loads answered in under 0.2 s. Cause not established.
- **Correction:** watch response times after the next deployment; consider short public caching for signed-out
  HTML of `/`, `/games`, `/blog`.

### T13 — Low — Admin area: robots block hides the noindex

- **Evidence:** `/admin/*` (46 screens, linked from each other only) answer 200 with `noindex, nofollow`, and
  robots.txt disallows `/admin`. `/install` redirects (307) to `/admin/integrations`.
- **Correction:** acceptable as is. If an admin URL ever appears in search results, remove the robots block so
  the noindex can be read.

### T14 — Low — No llms.txt

- **Evidence:** `/llms.txt` returns 404.
- **Correction:** optional; add once the public pages are settled.

## Checks that passed

| Area | Result |
|---|---|
| robots.txt | 200, `text/plain`, allows all, disallows `/admin`, names the sitemap |
| sitemap.xml | 200, `application/xml`, valid, 3 URLs, all 200 and self-canonical, same host |
| Canonical consistency | `/`, `/chatroom`, `/games`, `/blog` self-canonical on `https://yaarzo.com`; query and case variants canonicalize |
| HTTPS | HSTS present (`max-age=63072000`); http → https permanent |
| 404 handling | Unknown paths return status 404 with `noindex, nofollow` |
| Mobile usability (390 px) | No horizontal scrolling on any measured page; viewport tag present |
| Layout stability | Layout shift 0–0.078 (threshold 0.1) |
| Broken internal links | None: every link found in server or rendered HTML resolves to 200 (or to `/account`, which redirects) |
| Image ALT | No content images on public pages; the only image is the logo, which is decorative inside a labelled element |
| Language | `lang="en"` on every page |

## Lab timings (headless Chromium, cached after first visit)

| Page | Device | First byte (ms) | First paint (ms) | Largest paint (ms) | Layout shift | Words rendered |
|---|---|---:|---:|---:|---:|---:|
| `/` | Desktop | 138 | 660 | 1060 | 0.001 | 861 |
| `/` | Phone | 17 | 1080 | 1300 | 0 | 856 |
| `/chatroom` | Desktop | 5 | 1484 | 1484 | 0.003 | 86 |
| `/chatroom` | Phone | no answer in 20 s | — | — | — | — |
| `/games` | Desktop | 4 | 1200 | 1200 | 0 | 154 |
| `/games` | Phone | 10014 | 11296 | 11296 | 0 | 125 |
| `/blog` | Desktop | 4 | 2132 | 2132 | 0 | 44 |
| `/blog` | Phone | 4 | 1524 | 1524 | 0 | 44 |
| `/social/feed` | Desktop | 4 | 640 | 640 | 0 | 130 |
| `/social/feed` | Phone | 5 | 1716 | 1716 | 0 | 43 |
| `/account` | Desktop | 118 | 1132 | 1248 | 0.006 | 13 |
| `/account` | Phone | 112 | 1248 | 1828 | 0.078 | 13 |
