# Keyword Research and Management

## Delivered

The Content & SEO workspace retains Dashboard, Landing Pages, Blog, Categories, Media Library, Approvals, Review Schedule and Sitemap. It adds Keyword Research, Keyword Bank, Keyword Clusters, Competitor Keywords, Keyword-to-URL Mapping, Ranking Tracker and Keyword Opportunities, using the existing Yaarzo dark-neon styling.

Research configuration saves a Studio campaign and seven linked specialist tasks. Seeds, competitors, country, language, intent and discovery direction are retained in campaign objectives. Campaigns can be selected and resumed. Saving configuration does not execute a research run. Existing explicit owner activation and dependency gates govern Agent 02/03 runs. Specialist JSON deliverables can be imported with their exact task version; source-backed manual or bulk JSON imports are also supported. New records remain drafts.

Keyword records retain metric provenance, evidence URLs, retrieval dates, market, language, intent, discovery category, priority, opportunity, competitor, task associations and version. Missing metrics and rankings display Unavailable. Provider-reported values and estimates carry distinct labels. Keyword revision creates a new draft, clears approval and URL ownership, and keeps immutable history. Revisions with newly measured metrics require a fresh sourced research import.

Review binds to the current keyword version. Studio-associated keywords additionally require Agent 01's exact task-version approval. The approved bank and URL mapping screens always read approved records. Semantic cluster membership requires matching campaign, topic, audience and intent. Primary, secondary, supporting and question roles are recorded. Clusters include content type, recommended URL and priority.

URL mapping accepts existing Yaarzo destinations and existing non-archived CMS records. Conflicting same-keyword ownership across campaigns is blocked for the same market/language and serialized to prevent concurrent ownership races. CMS drafts remain drafts; keyword approval never publishes content.

Ranking observations require position, market, engine, device, date, provider, source and verification evidence. No continuous tracking or provider connection is implied. Competitor comparisons describe only gaps/shared keywords against the bounded saved approved inventory, not competitor traffic. Counts use actual database totals; data pages contain 50 keywords, and cluster/ranking detail lists are bounded to 100 records.

Filters, sort, campaign and pagination live in the URL. Bulk selection submits exact versions for review. CSV downloads export selected rows or the current page, with formula-injection escaping. Partial bulk submission reports how many records were saved before a failure.

## Security and MCP

Four private administrator-only tables: seo_keywords, seo_keyword_clusters, seo_keyword_rankings, seo_keyword_history. Browser clients have no write privileges; anonymous clients cannot read them. Public RPC wrappers are SECURITY INVOKER. Privileged helpers live in the non-exposed seo_keyword_private schema and verify the signed-in administrator before every operation. Histories and ranking observations are immutable.

Two protected MCP tools extend the existing catalog: get_keyword_bank and submit_keyword_research. Both require an authenticated OAuth client and caller-scoped administrator authorization. Remote submissions require the exact Agent 02/03 task/version. Agent executions receive bounded approved keyword and cluster context; no model change or automatic execution is introduced.

The migration's two newly introduced exposed-function warnings were eliminated by private helper wrappers. The 78 pre-existing security notices were left unchanged.

## Verification and limits

Isolated PostgreSQL tests exercise durable persistence, immutable history, missing metrics, metric/evidence provenance, Director review, stale and missing versions, campaign isolation, semantic clusters, existing destinations, cross-campaign ownership conflicts, sourced rankings, filters/counts, and anonymous/non-admin/browser-write refusal. UI tests exercise imports, campaign saves, bulk submissions, evidence, unavailable metrics, URL filters and CSV generation.

Browser checks opened all seven sections, confirmed their administrator sign-in gates and preserved CMS navigation, and confirmed anonymous MCP returns 401. Actual signed-in administrator screens and a real browser CSV download still need an existing administrator session. No authenticated ChatGPT research run was performed or claimed.

Live read-only checks confirmed all four tables enforce RLS, anonymous reads and browser writes are denied, keyword/cluster/ranking records are empty, CMS content remains empty, and execution_enabled is false. No SEO content was published and no sample or invented research was inserted.

Production build and changed-file lint passed. The full regression suite passed 100 files / 728 tests before the final additional rule tests; the final focused checks passed, including approved-only bank filtering and saved keyword context in agent requests.

Live anonymous checks also refused all four table reads and both keyword RPCs. Final browser verification again passed every keyword screen and anonymous MCP refusal. Administrator-session acceptance remains explicitly unverified.

Final regression result: 101 test files / 736 tests passed. Production compilation passed. Latest platform typecheck: build OK. No authenticated live research was run.
