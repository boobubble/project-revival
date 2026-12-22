# Yaarzo SEO Department — Phase 8: SEO Baseline and URL Inventory

Date of measurement: 22 December 2026 (UTC). Site measured: `https://yaarzo.com` (production, served by Vercel).
Repository: `boobubble/project-revival`, branch `main`.

Companion files:

- `docs/SEO_PHASE_8_URL_INVENTORY.csv` — every address checked, one row each, grouped by class.
- `docs/SEO_PHASE_8_TECHNICAL_AUDIT.md` — technical findings with severity, evidence, affected URLs and correction.
- `docs/SEO_PHASE_8_KEYWORD_OWNERSHIP.csv` — keyword-to-URL ownership matrix.

> The uploaded brief is cut off after ``docs/SEO_PHASE_8_TECH``. The third file name above is a best reading of
> that fragment, and the keyword matrix file was added because section 5 asks for one. Anything listed after
> that point in the original brief has not been seen and is not covered.

Nothing was published, no page or route was created, and no production setting was changed in this phase.

## 1. How the baseline was taken

| Source | What it gave | Limits |
|---|---|---|
| Direct requests to production as Googlebot (86 addresses) | Status, redirect chain, title, description, H1, robots, canonical, Open Graph, links in the server HTML | One request each, from one data centre |
| Headless Chromium on production, desktop 1280 px and phone 390 px (6 pages) | Rendered H1 and links, load timings, layout shift, failed requests | Lab numbers from a data centre, **not** real-visitor Core Web Vitals |
| Google Search Console, verified domain property `yaarzo.com` (owner access through the workspace connection "Rashmi's Google Search Console") | Pages, queries, countries, devices for 22 Sep – 21 Dec 2026; sitemap record; index record of 4 URLs | Only what Google reports; URL inspection reads the stored record, it is not a live test |
| Internet Archive listing for `yaarzo.com` | History of the domain | 73 captures, all from 2021–2022 |
| Repository route files | Which routes the app can serve | — |

Discovery started from the sitemap, the app's route files, every link found in server HTML, and a set of probe
addresses (country, language, legal and profile paths) used only to confirm what does **not** exist.

## 2. URL inventory summary

| Class | Count | What is in it |
|---|---:|---|
| 1. Existing and indexable | 17 | `/`, `/chatroom`, `/games`, plus 14 `/social/*` app screens that are indexable by accident |
| 2. Existing but noindex | 48 | `/blog` (empty), `/reset-password`, 46 `/admin/*` screens |
| 3. Redirected | 7 | http→https, www→non-www, trailing slashes, `/account`, `/install` |
| 4. Broken (404) | 29 | 9 addresses of the earlier website that Google still knows, plus probes |
| 5. Duplicate or canonicalized | 2 | `/Games`, `/?ref=test` |
| 6. Newly proposed — **not existing** | 8 | Kept in their own class; none is built |

Verified facts about what exists today:

- **Blog routes:** `/blog` exists and is `noindex, follow` because no post is published. No post URL exists.
- **Category pages:** none exist publicly.
- **Feature pages:** `/chatroom` and `/games` only. The home page describes chatrooms, feed, communities,
  competitions and poetry, but those link to `/social/*` app screens, not to public feature pages.
- **Country-specific pages:** none exist. `/india`, `/pakistan` return 404.
- **Language versions:** none exist. Every page declares `lang="en"`; there are no `hreflang` links.
- **Public profile routes:** none exist. `/profile/…` and `/u/…` return 404; `/social/profile` is the signed-in
  visitor's own screen.
- **Legal and trust pages:** `/about`, `/contact`, `/privacy`, `/terms` return 404.
- **Sitemap:** valid XML with 3 URLs (`/`, `/chatroom`, `/games`); all three answer 200 and are self-canonical.

## 3. Search Console baseline (real figures, 22 Sep – 21 Dec 2026)

Totals for the property: **176 clicks, 227 impressions** (desktop 145 clicks / 180 impressions, mobile 31 / 47).

| Page | Clicks | Impressions | Avg position |
|---|---:|---:|---:|
| `https://yaarzo.com/` | 99 | 149 | 2.4 |
| `https://www.yaarzo.com/` | 77 | 98 | 2.9 |
| `https://yaarzo.com/faisalabad-chat-room` | 0 | 9 | 13.8 |
| `https://yaarzo.com/hyderabad-india-chat-room` | 0 | 3 | 60.3 |
| `https://yaarzo.com/poetry/category/patriotism` | 0 | 2 | 39.0 |
| `https://yaarzo.com/bengaluru-chat-room` | 0 | 1 | 88.0 |
| `https://yaarzo.com/poetry` | 0 | 1 | 32.0 |
| `https://www.yaarzo.com/chatroom/entry` | 0 | 1 | 1.0 |

| Query | Clicks | Impressions | Avg position |
|---|---:|---:|---:|
| yaarzo | 168 | 179 | 1.0 |
| yaarzo.com | 2 | 22 | 20.9 |
| site:yaarzo.com | 0 | 4 | 1.0 |
| urdumaza chat lobby | 0 | 3 | 57.0 |

| Country | Clicks | Impressions | Avg position |
|---|---:|---:|---:|
| Pakistan | 104 | 107 | 1.0 |
| India | 58 | 70 | 1.3 |
| United Kingdom | 3 | 4 | 1.3 |
| Canada | 1 | 1 | 1.0 |
| USA | 1 | 26 | 17.9 |
| Australia | 0 | 0 | — |

(Other countries with 1–3 impressions each: Germany, Indonesia, Morocco, Egypt, Iran, Kenya, Brazil, France,
Turkey, Sudan, Côte d'Ivoire, DR Congo, Guinea.)

What this shows:

1. **All search traffic is brand traffic.** 170 of 176 clicks come from "yaarzo" and "yaarzo.com". No
   non-brand query produced a click in three months.
2. **Pakistan is the largest market today (59% of clicks), India second (33%).**
3. **An earlier version of the site had city chat-room pages and poetry pages.** Google still holds them
   (`/faisalabad-chat-room`, `/hyderabad-india-chat-room`, `/bengaluru-chat-room`, `/poetry`,
   `/poetry/category/patriotism`, and, as referring pages, `/dating-chat-room`,
   `/chat-rooms-without-registration-2026`, `/find-friends`). All now return 404 with no redirect.
4. **Sitemap record at Google is stale:** submitted 6 Aug 2026, last downloaded 2 Sep 2026, 82 URLs counted at
   that time, 1 error reported (Google gives a count, not the cause). Today's sitemap has 3 URLs and has not
   been re-read.
5. **Index record:** home page — "Page with redirect", last crawled 3 Dec 2026 (it no longer redirects today);
   `/chatroom` and `/games` — "URL is unknown to Google"; `/faisalabad-chat-room` — "Crawled – currently not
   indexed", last crawled 14 Aug 2026.

The list of the 82 earlier sitemap URLs is not available from Search Console, the repository or the Internet
Archive (whose captures are all from a 2021–2022 food-delivery site on the same domain). Only the 9 addresses
above are verified.

## 4. Tool availability

| Tool | Status | Evidence |
|---|---|---|
| Google Search Console | **Available** | Verified domain property `sc-domain:yaarzo.com`, owner permission. The connection belongs to the workspace and is not linked to this project (not needed for reading). |
| Google Analytics 4 | **Not available** | No connection in the workspace; no analytics tag in production HTML or in the repository. Sessions, engagement and conversions cannot be reported. |
| Bing Webmaster Tools | **Not available** | No connection; no `msvalidate.01` tag in production HTML. |

Missing data, stated plainly: no visits, no sign-up or conversion figures, no Bing data, no real-visitor Core
Web Vitals (the site has too little traffic for Google's field report in any case), and no keyword search
volumes — none are quoted anywhere in this phase.

## 5. Technical baseline — headline findings

Full detail is in `docs/SEO_PHASE_8_TECHNICAL_AUDIT.md`.

| # | Severity | Finding |
|---|---|---|
| T1 | Critical | Home page server HTML has no heading, no text and no links — only "Opening Yaarzo…". Its 860 words and 18 links exist only after scripts run. |
| T2 | Critical | Logo image returns 404 on yaarzo.com on every page (works only on Lovable hosting). **Fixed in the repository in this turn; live after the next deployment.** |
| T3 | High | 9 known addresses of the earlier site return 404 with no redirect; earlier 82-URL sitemap is gone. |
| T4 | High | 14 `/social/*` signed-in screens answer 200 to crawlers with no `noindex`, no canonical, templated descriptions and two H1s. |
| T5 | High | Google's stored sitemap record is 3½ months old with 1 error; `/chatroom` and `/games` unknown to Google. |
| T6 | Medium | `www` → non-www and trailing-slash redirects are temporary (307), not permanent. `www` still collects 44% of clicks. |
| T7 | Medium | No structured data on any page. |
| T8 | Medium | No share image (`og:image`) on any page; `/chatroom` and `/games` lack Twitter title/description. |
| T9 | Medium | `/chatroom` has two identical H1s and a generic title; `/account?mode=signin` is indexable and thin. |
| T10 | Medium | No About, Contact, Privacy, Terms or community-guidelines page. |
| T11 | Low | `/Games` (capital letter) answers 200 as a duplicate; canonical handles it. |
| T12 | Low | All HTML is sent `private, no-store`; one slow response (10 s) and one timeout were seen in 12 phone/desktop loads. |
| T13 | Low | Admin area is both blocked in robots.txt and marked noindex; the block hides the noindex from crawlers. |
| T14 | Low | No `llms.txt`. |

What is healthy: HTTPS with HSTS, a single canonical host, valid robots.txt and sitemap, correct 404 status for
missing pages (with `noindex`), self-canonicals on the three sitemap pages, no horizontal scrolling at 390 px,
layout shift ≤ 0.08 on every measured page, and lab paint times of 0.6–2.1 s.

## 6. Country and language market inventory

No country or language page exists. The table records evidence only; it does not approve any page.

| Market | Search Console evidence (90 days) | Existing Yaarzo destination | Languages to evaluate | Verified today? | Status |
|---|---|---|---|---|---|
| Pakistan | 104 clicks, 107 impressions, all brand; earlier `/faisalabad-chat-room` had 9 impressions at position 13.8 | None specific. General `/chatroom` only | English, Urdu, Roman Urdu | Intent: partly (one legacy page). Localization: no. Destination: no | Research first |
| India | 58 clicks, 70 impressions, all brand; earlier Hyderabad and Bengaluru pages had 4 impressions at positions 60–88 | None specific. Home description says "An Indian chat app" | English, Hindi, Hinglish | Intent: weak. Localization: no. Destination: no | Research first |
| UK | 3 clicks, 4 impressions | None | English | No | Hold |
| USA | 1 click, 26 impressions, position 17.9 (query "yaarzo.com") | None | English | No | Hold |
| Canada | 1 click, 1 impression | None | English; French not justified by any evidence | No | Hold |
| Australia | No impressions | None | English | No | Hold |

Conditions before any country or language page is built:

1. **Destination:** a real room, community or lobby for that market exists and is reachable without sign-in.
   Chatrooms on the live database were not inspected in this phase.
2. **Intent:** keyword research with real volumes for that market (not done here — no volume data was used).
3. **Localization:** native-reviewed copy. Urdu needs right-to-left layout; Roman Urdu and Hinglish have no
   language code of their own for `hreflang`, so they would be content variants, not separate language versions.
4. **Uniqueness:** each page must differ in substance; city pages that differ only by city name are the
   pattern Google left as "Crawled – currently not indexed" on the earlier site.

## 7. Keyword ownership preparation

The matrix is in `docs/SEO_PHASE_8_KEYWORD_OWNERSHIP.csv`. Summary:

| Existing URL | Primary intent it owns | Proposed primary keyword | Cannibalization risk |
|---|---|---|---|
| `/` | Brand + "free online chat rooms / make friends online" | yaarzo (brand); free online chat rooms | Medium with `/chatroom` |
| `/chatroom` | Enter the live chat | yaarzo chatroom (navigational) | Medium with `/` |
| `/games` | Play multiplayer games with friends | play ludo online with friends | Low |
| `/blog` | Guides and stories (informational) | none until posts exist | Low |

Rules applied: one primary intent per URL; the home page owns the generic "free online chat rooms" intent and
`/chatroom` is positioned as the navigational entry, so the two do not compete. `/social/*`, `/account` and
`/admin/*` own no keyword. No keyword is assigned to a page that does not exist; unowned intents (city and
country chat rooms, poetry/shayari, chat without registration, dating chat) are listed at the bottom of the
matrix as "no owner yet".

## 8. Recommended order of work (not started)

1. Deploy the logo fix (T2).
2. Make the home page content part of the server HTML (T1).
3. Decide, URL by URL, what happens to the earlier addresses: permanent redirect to the closest live page, or a
   deliberate 410. Needs the old URL list from whoever holds the earlier site (T3).
4. Mark `/social/*` and `/account` `noindex` (T4, T9).
5. Resubmit the sitemap in Search Console and request indexing of `/chatroom` and `/games` (T5).
6. Make host and trailing-slash redirects permanent in the Vercel settings (T6).
7. Add structured data, a share image, and the trust pages (T7, T8, T10).
8. Only then: keyword research with real volumes, followed by country and language decisions.

## 9. Not verified in this phase

- Real-visitor Core Web Vitals, GA4 and Bing data (no access).
- The full list of earlier URLs (only 9 verified).
- Which chatrooms and communities actually exist for each country (live database not inspected).
- Signed-in pages; all checks were made signed out.
- Anything in the brief after the point where the uploaded file is cut off.
