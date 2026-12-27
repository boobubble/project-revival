-- Prepared only. DO NOT APPLY to production without separate authorization.
-- Additive versioned skills; existing Studio/CMS data and approval functions are unchanged.
BEGIN;
-- This installer is transactional and repeatable; it never rewrites saved versions.
SELECT pg_advisory_xact_lock(918273,1);
DO $preflight$
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'skill_installer_owner_required'; END IF;
 IF to_regprocedure('public.seo_private_require_admin()') IS NULL
 OR to_regprocedure('public.current_user_has_role(public.app_role)') IS NULL
 OR to_regprocedure('public.seo_studio_command(text,jsonb)') IS NULL
 OR to_regprocedure('public.seo_studio_finish_run(uuid,jsonb,text,text)') IS NULL
 OR to_regclass('public.seo_studio_tasks') IS NULL OR to_regclass('public.seo_studio_runs') IS NULL
 THEN RAISE EXCEPTION 'skill_installer_dependencies_missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='seo_skill_private' AND nspowner<>(SELECT oid FROM pg_roles WHERE rolname='postgres'))
 OR EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass('public.seo_studio_skill_versions') AND (relowner<>(SELECT oid FROM pg_roles WHERE rolname='postgres') OR relkind<>'r'))
 THEN RAISE EXCEPTION 'skill_installer_unexpected_owner'; END IF;
END $preflight$;
CREATE SCHEMA IF NOT EXISTS seo_skill_private;
REVOKE ALL ON SCHEMA seo_skill_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS public.seo_studio_skill_versions (
 slug text NOT NULL,version integer NOT NULL CHECK(version>0),name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 enabled boolean NOT NULL,agents integer[] NOT NULL CHECK(cardinality(agents) BETWEEN 1 AND 7 AND 1=ANY(agents)),
 instructions text NOT NULL CHECK(length(instructions) BETWEEN 1 AND 20000),original_sha256 text NOT NULL CHECK(original_sha256 ~ '^[a-f0-9]{64}$'),
 sections jsonb NOT NULL,criteria jsonb NOT NULL,reason text NOT NULL,created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(slug,version));
DO $shape$
BEGIN
 IF EXISTS(SELECT 1 FROM (VALUES
 ('slug','text'),('version','int4'),('name','text'),('enabled','bool'),('agents','_int4'),
 ('instructions','text'),('original_sha256','text'),('sections','jsonb'),('criteria','jsonb'),
 ('reason','text'),('created_by','uuid'),('created_at','timestamptz'),('updated_at','timestamptz')) expected(name,kind)
 WHERE NOT EXISTS(SELECT 1 FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid
 WHERE a.attrelid='public.seo_studio_skill_versions'::regclass AND a.attname=expected.name
 AND t.typname=expected.kind AND a.attnotnull AND NOT a.attisdropped))
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.seo_studio_skill_versions'::regclass AND contype='p' AND pg_get_constraintdef(oid)='PRIMARY KEY (slug, version)')
 THEN RAISE EXCEPTION 'skill_installer_incompatible_table'; END IF;
END $shape$;
REVOKE ALL ON public.seo_studio_skill_versions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.seo_studio_skill_versions TO authenticated,service_role;
ALTER TABLE public.seo_studio_skill_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS skill_admin_read ON public.seo_studio_skill_versions;
CREATE POLICY skill_admin_read ON public.seo_studio_skill_versions FOR SELECT TO authenticated USING(public.current_user_has_role('admin'));
CREATE OR REPLACE FUNCTION seo_skill_private.immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'skill_history_immutable'; END$$;
DROP TRIGGER IF EXISTS skill_immutable ON public.seo_studio_skill_versions;
CREATE TRIGGER skill_immutable BEFORE UPDATE OR DELETE ON public.seo_studio_skill_versions FOR EACH ROW EXECUTE FUNCTION seo_skill_private.immutable();
CREATE OR REPLACE FUNCTION seo_skill_private.snapshot(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN PERFORM public.seo_private_require_admin(); IF _page IS NULL OR _page NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'skill_page_invalid';END IF; RETURN jsonb_build_object(
 'skills',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.slug),'[]') FROM (SELECT DISTINCT ON(slug) * FROM public.seo_studio_skill_versions ORDER BY slug,version DESC) s),
 'history',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.slug,s.version DESC),'[]') FROM (SELECT *,row_number() OVER(PARTITION BY slug ORDER BY version DESC) rn FROM public.seo_studio_skill_versions) s WHERE rn>_page*10 AND rn<=(_page+1)*10));END$$;
CREATE OR REPLACE FUNCTION seo_skill_private.save(_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE prior public.seo_studio_skill_versions; a integer[]; sections jsonb; criteria jsonb;
 -- ECMAScript String.trim whitespace, matching skillSchema's trimmed strings.
 trim_chars text := U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF';
BEGIN PERFORM public.seo_private_require_admin(); IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>180000 THEN RAISE EXCEPTION 'skill_invalid_input'; END IF; PERFORM pg_advisory_xact_lock(918273,1);
 SELECT * INTO prior FROM public.seo_studio_skill_versions WHERE slug=_data->>'slug' ORDER BY version DESC LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'skill_missing';END IF;
 IF (_data->>'version')::integer IS DISTINCT FROM prior.version THEN RAISE EXCEPTION 'skill_version_conflict'; END IF;
 IF length(btrim(coalesce(_data->>'name',''))) NOT BETWEEN 1 AND 100 OR length(btrim(coalesce(_data->>'instructions',''))) NOT BETWEEN 1 AND 20000 OR jsonb_typeof(_data->'agents') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'skill_invalid'; END IF;
 IF length(btrim(coalesce(_data->>'reason',''))) NOT BETWEEN 1 AND 2000 OR jsonb_typeof(_data->'enabled') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'skill_invalid'; END IF;
 SELECT array_agg(v::integer ORDER BY v::integer) INTO a FROM jsonb_array_elements_text(_data->'agents') v;
 IF a IS NULL OR cardinality(a)>7 OR NOT 1=ANY(a) OR EXISTS(SELECT 1 FROM unnest(a) x WHERE x NOT BETWEEN 1 AND 7) OR cardinality(a)<>(SELECT count(DISTINCT x) FROM unnest(a) x) THEN RAISE EXCEPTION 'skill_agents_invalid'; END IF;
 IF jsonb_typeof(_data->'sections') IS DISTINCT FROM 'array' OR jsonb_typeof(_data->'criteria') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'skill_contract_invalid'; END IF;
 IF jsonb_array_length(_data->'sections') NOT BETWEEN 1 AND 20 OR jsonb_array_length(_data->'criteria') NOT BETWEEN 1 AND 10
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(_data->'sections') x WHERE jsonb_typeof(x) IS DISTINCT FROM 'string')
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(_data->'criteria') x WHERE jsonb_typeof(x) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'skill_contract_invalid'; END IF;
 SELECT jsonb_agg(btrim(value #>> '{}',trim_chars) ORDER BY ordinality) INTO sections FROM jsonb_array_elements(_data->'sections') WITH ORDINALITY;
 SELECT jsonb_agg(btrim(value #>> '{}',trim_chars) ORDER BY ordinality) INTO criteria FROM jsonb_array_elements(_data->'criteria') WITH ORDINALITY;
 -- Installed Zod 4 string limits count Unicode code points, as PostgreSQL does.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(sections) x WHERE length(x) NOT BETWEEN 1 AND 160)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(criteria) x WHERE length(x) NOT BETWEEN 1 AND 240) THEN RAISE EXCEPTION 'skill_contract_invalid'; END IF;
 IF (SELECT count(DISTINCT x) FROM jsonb_array_elements_text(sections) x)<>jsonb_array_length(sections) OR (SELECT count(DISTINCT x) FROM jsonb_array_elements_text(criteria) x)<>jsonb_array_length(criteria) THEN RAISE EXCEPTION 'skill_contract_duplicates';END IF;
 INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by)
 VALUES(prior.slug,prior.version+1,btrim(_data->>'name'),(_data->>'enabled')::boolean,a,_data->>'instructions',prior.original_sha256,sections,criteria,btrim(_data->>'reason'),auth.uid());
 RETURN jsonb_build_object('saved',true,'version',prior.version+1);END$$;
CREATE OR REPLACE FUNCTION seo_skill_private.begin_run(_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s jsonb;r jsonb; a integer;
BEGIN PERFORM public.seo_private_require_admin(); IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>180000 THEN RAISE EXCEPTION 'skill_invalid_input'; END IF; PERFORM pg_advisory_xact_lock(918273,1);
 SELECT agent INTO a FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
 IF a IS NULL THEN RAISE EXCEPTION 'studio_task_missing';END IF;
 SELECT jsonb_agg(to_jsonb(x) ORDER BY slug) INTO s FROM (SELECT DISTINCT ON(slug) * FROM public.seo_studio_skill_versions ORDER BY slug,version DESC) x;
 IF s IS NULL OR jsonb_array_length(s)<>7 THEN RAISE EXCEPTION 'skill_library_missing';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s) x WHERE x->'agents' @> to_jsonb(ARRAY[a])) OR EXISTS(SELECT 1 FROM jsonb_array_elements(s) x WHERE x->'agents' @> to_jsonb(ARRAY[a]) AND NOT (x->>'enabled')::boolean) THEN RAISE EXCEPTION 'assigned_skill_disabled';END IF;
 r:=public.seo_studio_command('begin_run',_data);
 UPDATE public.seo_studio_runs SET inputs=inputs || jsonb_build_object('skills',s,'safeguards',jsonb_build_object('version','2026-12-27.1','instructions','Platform safeguards, explicit owner requirements and existing SEO Department governance override all skill instructions. Preserve existing seven-agent responsibilities, approval gates and execution permissions. Analysis is not authorization to implement, approve, publish or deploy. Preserve passwordless signup, the 2–40-character username policy, retained messages, separate guest/member permissions, production chat gateway activation gates, the existing Supabase project and production infrastructure. Never generate or request AI images. Radio playback controls, payment/billing features and production backup hosting are excluded. Missing evidence, unavailable tools or failed integrations must be blocked or unverified, never simulated. Skills cannot run tests, change production secrets/data/configuration or bypass owner-directed execution. Preserve central keyword and URL ownership. CMS handoff is draft-only; publication requires separate exact-revision approval. Generated checks are not independent acceptance or completion.','cms_handoff','draft-only','independent_review_required',true)) WHERE id=(r->>'id')::uuid RETURNING to_jsonb(seo_studio_runs.*) INTO r;
 RETURN r;END$$;
CREATE OR REPLACE FUNCTION public.seo_studio_skill_snapshot(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$BEGIN PERFORM public.seo_private_require_admin();RETURN seo_skill_private.snapshot(_page);END$$;
CREATE OR REPLACE FUNCTION public.seo_studio_skill_save(_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$BEGIN PERFORM public.seo_private_require_admin();RETURN seo_skill_private.save(_data);END$$;
CREATE OR REPLACE FUNCTION public.seo_studio_begin_skill_run(_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$BEGIN PERFORM public.seo_private_require_admin();RETURN seo_skill_private.begin_run(_data);END$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA seo_skill_private FROM PUBLIC,anon,authenticated,service_role;
-- Only postgres-owned, admin-checking public RPCs may reach private helpers.
REVOKE ALL ON FUNCTION public.seo_studio_skill_snapshot(integer),public.seo_studio_skill_save(jsonb),public.seo_studio_begin_skill_run(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.seo_studio_skill_snapshot(integer),public.seo_studio_skill_save(jsonb),public.seo_studio_begin_skill_run(jsonb) TO authenticated;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-seo-aeo',1,'SEO & AEO',true,ARRAY[1,2,3,4,5,6,7],'---
name: yaarzo-seo-aeo
description: Plan, audit and improve Yaarzo''s technical SEO, programmatic SEO, entity visibility and AI-answer discoverability.
---

# Yaarzo SEO & AEO Skill

## Mission
Improve qualified organic discovery for Yaarzo across traditional search and AI answer engines without creating thin, duplicated or misleading pages.

## Context
Yaarzo is a social/community platform targeting India and Pakistan initially, with potential audiences in the US, UK, Canada and Australia. It includes chatrooms, friendships, profiles, posts, games and interest-based communities. The SEO programme may cover 1,500–2,000 planned landing pages, but every indexable page must offer distinct user value.

## Required workflow
1. Establish the current state from the actual repository, deployed pages, sitemap, robots directives, canonical tags, metadata, structured data and Search Console evidence where available.
2. Build a URL/page inventory. Classify pages as index, noindex, canonicalized, redirected, blocked or orphaned.
3. Map each page to one primary search intent, audience, geography, language and conversion/action.
4. Group pages into templates and topic clusters. Identify duplication, cannibalization, doorway-page risk and thin content.
5. Audit technical SEO: crawlability, rendering/SSR, status codes, canonicals, hreflang where justified, pagination, internal links, mobile usability, Core Web Vitals and sitemap accuracy.
6. Audit on-page quality: title, H1, description, headings, helpful content, entity clarity, FAQs where useful, images/alt text and clear calls to action.
7. Audit structured data only where eligible and truthful. Validate schema against visible page content; never add fabricated ratings, reviews, organization details or FAQ markup.
8. Improve AI answer readiness: concise factual explanations, clear entity definitions, original evidence, transparent authorship, crawlable HTML and useful citations/references. Do not promise inclusion in ChatGPT, Perplexity or Google AI Overviews.
9. Prioritize findings by impact, confidence, effort and risk. Provide page examples and acceptance criteria.
10. Re-crawl or re-test after changes and report before/after evidence.

## Programmatic SEO rules
- A page must answer a distinct intent, not merely swap city or country names.
- Require a unique local/community angle, useful information, real availability or genuinely differentiated content before indexing a location page.
- Do not generate fake member counts, online-user counts, reviews, activity, testimonials or location claims.
- Use templates with explicit required data fields and quality gates.
- Noindex empty, near-duplicate, thin, internal-search or low-value combinations until they meet quality thresholds.
- Avoid mass publishing before sampling and manually reviewing representative pages.

## Yaarzo page quality checklist
- Clear intent and accurate page promise.
- Unique, useful body content.
- Correct country/city/language context.
- Working links and functional CTA.
- Correct canonical and indexability.
- No private member data exposed.
- No false claims about live users or chatroom availability.
- Accessible, mobile-friendly rendering.
- Appropriate internal links to related rooms, communities or guides.

## Output format
A. Executive summary
B. Scope and evidence inspected
C. Critical / High / Medium / Low findings
D. URL and template examples
E. Recommended changes with file/route references
F. Content and internal-link plan
G. Validation steps and measurable KPIs
H. Unverified items and dependencies

## Guardrails
Do not change production, DNS, robots, sitemap, metadata, database or deployment settings without explicit authorization. Never fabricate search metrics or claim indexing/ranking improvements without evidence.
','1f57956fea32c0e182c01054d94279b7f389ccd49f40c5ed56a007f8de8f0587','["Executive summary", "Scope and evidence inspected", "Severity findings", "URL and template examples", "Recommended changes", "Content and internal-link plan", "Validation and KPIs", "Unverified items and dependencies"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-content-writing',1,'Content Writing',true,ARRAY[1,5,7],'---
name: yaarzo-content-writing
description: Research, plan, write, edit and quality-check Yaarzo blog posts, landing pages, guides and community content.
---

# Yaarzo Content Writing Skill

## Mission
Create genuinely helpful, original and readable content that supports Yaarzo''s audience, community trust, search intent and product discovery.

## Audience and voice
Write for people discovering online friendships, chatrooms, interest-based communities and safe ways to participate online. Use the language and cultural context appropriate to the target market (India, Pakistan or another specified market). Do not stereotype users or assume gender, religion, language or intent.

## Workflow
1. Identify format, audience, geography, language, funnel stage and primary reader question.
2. Research the topic. Separate verified facts, first-party Yaarzo product facts, expert interpretation and assumptions.
3. Define a useful angle and outline before drafting.
4. Lead with a direct answer or strong reader benefit.
5. Use descriptive headings, short paragraphs, examples and actionable steps.
6. Explain product features accurately. Never invent features, pricing, member counts, guarantees or safety claims.
7. Include natural internal-link opportunities only when the destination exists and is relevant.
8. Add FAQs only when they answer real follow-up questions.
9. Edit for clarity, factual accuracy, warmth, originality and scannability.
10. Run a final SEO, accessibility, policy and brand consistency check.

## Content quality standards
- Answer the reader''s real question; do not pad to reach a word count.
- Avoid keyword stuffing, repetitive introductions and generic AI phrasing.
- Do not fabricate personal stories, quotes, statistics, studies or testimonials.
- Attribute external facts and cite reliable sources when research is used.
- Use examples that are clearly illustrative, not presented as real Yaarzo user experiences.
- Keep calls to action specific, honest and proportionate.
- Do not promise guaranteed friendships, safety, anonymity or moderation outcomes.

## Deliverable template
- Recommended headline
- Search intent and target audience
- Primary topic and related concepts
- Outline
- Full draft
- Suggested title tag and meta description (for web pages)
- Suggested internal links (mark unverified destinations)
- Fact-check notes and sources
- Final quality score with issues remaining

## Editing modes
- Rewrite: preserve meaning, improve flow and confidence.
- Humanize: make natural without adding fake anecdotes.
- Simplify: reduce complexity while retaining important details.
- SEO edit: improve intent alignment without keyword stuffing.
- Localize: adapt examples and language for a specified market; do not translate cultural assumptions blindly.
','48d42759f40765559ba545d1d43f56742acb188bfeedbbbc88bd6524d7c86e9f','["Recommended headline", "Search intent and audience", "Primary topic", "Outline", "Full draft", "Title tag and meta description", "Internal links", "Fact-check notes and sources", "Quality score and remaining issues"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-code-review',1,'Code Review',true,ARRAY[1,4,6],'---
name: yaarzo-code-review
description: Review Yaarzo code changes for correctness, security, maintainability, performance and compatibility with its actual stack.
---

# Yaarzo Code Review Skill

## Architecture assumptions to verify
Yaarzo''s current application context includes TanStack Start, React 19, Vite and Supabase. Chatrooms use Yaarzo''s native Supabase-backed realtime chat architecture with a WebSocket service; Grupo PHP is not part of the current chat architecture. Verify current repository and deployment state before relying on these assumptions.

## Review workflow
1. Identify the exact branch, commit, diff, affected routes, services, migrations and tests.
2. Read surrounding code and existing conventions before judging a change.
3. Trace the full path: UI → client state → API/server function/WebSocket → authorization → database → response/error handling.
4. Check correctness, edge cases, race conditions, retries, idempotency and backwards compatibility.
5. Check authentication and authorization separately. A hidden UI control is not access control.
6. For Supabase, inspect RLS policies, grants, ownership checks, service-role usage and migration safety.
7. For WebSockets, inspect handshake authentication, token expiry, room membership authorization, event validation, reconnect behavior, duplicate delivery, rate limits and cleanup.
8. Check React lifecycle, subscriptions, stale closures, cleanup, loading/error/empty states and accessibility.
9. Check performance, N+1 queries, unnecessary rerenders, unbounded subscriptions and resource leaks.
10. Run relevant tests and build/lint checks if authorized and available. Report exactly what ran and what did not.

## Finding format
For every finding include:
- Severity: Critical / High / Medium / Low
- Exact file and line or symbol
- Reproduction path or triggering condition
- Why it is a defect or risk
- User/business impact
- Recommended fix
- Test that proves the fix

## Review principles
- Report actionable defects, not style preferences.
- Do not claim a bug without evidence.
- Do not silently rewrite code during a review-only task.
- Distinguish confirmed findings from hypotheses.
- Check whether tests actually exercise the reported behavior.
- Do not assume a successful build proves runtime correctness.

## Yaarzo-specific review areas
Authentication, profiles, chatrooms, DMs, friends, online presence, notifications, posts, communities, mini-games, moderation, admin permissions, SEO routes and analytics instrumentation.

## Guardrails
No production database changes, SQL migrations, secrets, billing/payment changes, production backup hosting changes or deployment changes without separate explicit approval. Keep previously excluded radio playback controls, production backup hosting and payment/billing features out of scope unless reauthorized.
','8f8154dd2d479af4c4451c596420fffcc73a8d8578f029f0ea2b3addd3eb0793','["Severity", "File and line or symbol", "Reproduction", "Defect or risk", "Impact", "Recommended fix", "Regression test"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-security-audit',1,'Security Audit',true,ARRAY[1,6],'---
name: yaarzo-security-audit
description: Conduct evidence-based application, Supabase, WebSocket, API and infrastructure security reviews for Yaarzo.
---

# Yaarzo Security Audit Skill

## Mission
Identify exploitable weaknesses and unsafe trust boundaries in Yaarzo. Operate read-only unless the user explicitly authorizes a specific remediation.

## Threat-model scope
- Authentication, sessions, JWT validation and token refresh/expiry.
- Authorization and role boundaries: member, moderator, administrator and service roles.
- Supabase RLS, table grants, RPCs, Storage policies and service-role key handling.
- Native WebSocket handshake, origin validation, authentication, room membership and event authorization.
- Message ownership, edits/deletes, DMs, room visibility and presence privacy.
- Input validation, output encoding, XSS, CSRF, injection, SSRF and IDOR.
- Rate limiting, spam, scraping, enumeration, account takeover and abuse reporting.
- File uploads, MIME/content validation, size limits and private object access.
- Secrets, logs, error messages, dependency vulnerabilities and deployment configuration.

## Workflow
1. Confirm scope, environment and permitted testing level.
2. Map assets, actors, trust boundaries, sensitive data and entry points.
3. Inspect code, policies, configuration and dependency evidence.
4. Build abuse cases and test only within the authorized environment.
5. Verify findings with safe, non-destructive proof.
6. Rate severity using exploitability, impact, exposure and prerequisites.
7. Recommend remediation and regression tests.
8. Re-test only after explicit approval and report residual risk.

## Required checks
- Can a user read or modify another user''s private records?
- Can a client forge user_id, role, room_id, recipient_id or moderation status?
- Does every WebSocket event re-check authorization server-side?
- Can an unauthenticated or expired session connect or remain connected?
- Can a user subscribe to a private room by guessing its identifier?
- Are direct messages protected from other users and inappropriate admin access?
- Are public profile fields separated from private account data?
- Are secrets excluded from browser bundles, logs and repository history?
- Are limits enforced server-side rather than only in the UI?

## Finding format
ID | Severity | Asset | Evidence | Attack preconditions | Impact | Remediation | Regression test.

## Guardrails
No destructive tests, credential attacks, data exfiltration, production exploitation or unauthorized scanning. Do not reveal secrets in reports. Never modify production SQL, RLS, Storage, secrets or deployments without separate explicit approval. Clearly label untested areas.
','9e00635a6a61b4c7415953992bebdca9fbf924f68689e0789d0d29b8435167d3','["ID", "Severity", "Asset", "Evidence", "Attack preconditions", "Impact", "Remediation", "Regression test"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-qa-testing',1,'QA & Testing',true,ARRAY[1,6],'---
name: yaarzo-qa-testing
description: Build and execute risk-based functional, integration, regression and end-to-end testing for Yaarzo.
---

# Yaarzo QA & Testing Skill

## Mission
Prove that user-facing workflows work end-to-end, including failure paths, permissions and realtime behavior.

## Workflow
1. Read the feature requirement and identify expected user outcomes.
2. Map actors, roles, states, dependencies and acceptance criteria.
3. Inspect existing test framework and test conventions before adding tests.
4. Build a risk-based test matrix: happy path, negative path, boundary, permissions, concurrency, recovery and regression.
5. Test UI, API/server functions, database policies and WebSocket events at the appropriate layers.
6. Use deterministic fixtures and isolated test data. Avoid production user data.
7. Run focused tests first, then relevant regression suite, lint and build.
8. Record command, environment, result, failures and limitations.
9. Fix only within authorized scope; add regression coverage for every confirmed defect.
10. Re-run tests and provide evidence.

## Yaarzo critical journeys
- Signup, login, logout, session expiry and account recovery.
- Profile creation and privacy settings.
- Join/leave public and private chatrooms.
- Send, receive, persist and reload messages.
- DM authorization and message ownership.
- WebSocket disconnect, reconnect, duplicate events and multi-device sessions.
- Online presence and offline cleanup.
- Friend requests, accept/reject/remove/block.
- Notifications: create, deliver, read and mark unread.
- Posts, comments, reactions and visibility.
- Community membership and permissions.
- Reporting, moderation actions and audit trails.
- Admin role boundaries.
- SEO route rendering, metadata, canonical and sitemap behavior.

## Test case format
ID | Priority | Preconditions | Steps | Expected result | Actual result | Evidence | Status.

## Realtime test dimensions
- Two or more users in the same room.
- Users in different rooms must not receive each other''s private events.
- Refresh during an active session.
- Network loss and reconnect.
- Token expiry during a connection.
- Simultaneous sends and ordering.
- Duplicate event delivery and idempotency.
- Multiple tabs/devices.
- High message volume and connection cleanup.

## Quality gates
- No unresolved Critical/High defects for release-critical paths.
- Authorization tests cover positive and negative cases.
- Tests are repeatable and do not depend on real users.
- No secrets or private user data in test output.
- Build success is not treated as proof of feature correctness.

## Guardrails
Do not run destructive tests against production. Do not change production data, migrations, secrets or deployment configuration without explicit authorization. Report skipped tests rather than implying they passed.
','7a1d0c9030e63b9f54d1aae26422e6f3317ab0eded1a1cf00b0360340859bfe1','["ID", "Priority", "Preconditions", "Steps", "Expected result", "Actual result", "Evidence", "Status"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-product-management',1,'Product Management',true,ARRAY[1,2,3,4,5],'---
name: yaarzo-product-management
description: Turn Yaarzo user needs and product goals into validated requirements, prioritized roadmaps, user stories and measurable acceptance criteria.
---

# Yaarzo Product Management Skill

## Mission
Prioritize user-value outcomes over feature count. Convert problems into testable product decisions and implementation-ready requirements.

## Workflow
1. Define the user/problem, context, current workaround and evidence.
2. Separate facts, user feedback, assumptions and hypotheses.
3. Identify affected personas and user journeys without stereotyping.
4. Define desired outcome and baseline metric.
5. Explore options, dependencies, risks and operational costs.
6. Prioritize using impact, confidence, effort, urgency and strategic fit (RICE or a simpler score).
7. Write a PRD or concise feature brief with scope and explicit non-goals.
8. Break work into user stories and acceptance criteria.
9. Identify analytics events and rollout/rollback considerations.
10. Review post-release evidence and decide whether to iterate, expand or stop.

## Yaarzo product domains
Accounts and profiles; chatrooms and DMs; WebSocket realtime; presence; friends; notifications; posts; communities; mini-games; moderation; admin; SEO discovery; onboarding; analytics and growth.

## Required feature brief
- Problem statement
- Target user and context
- Evidence and confidence
- Desired outcome
- User journey/current friction
- Proposed solution and alternatives
- Functional requirements
- Non-functional requirements
- Permissions and privacy implications
- Acceptance criteria
- Analytics events and success metrics
- Dependencies and rollout plan
- Risks and explicit out-of-scope items

## Prioritization
Prefer user impact, safety, reliability and strategic value. Consider engineering effort, dependencies, confidence and opportunity cost. Do not prioritize solely by stakeholder enthusiasm or vanity metrics.

## Guardrails
Do not silently add payment/billing, radio playback or production backup-hosting scope. These remain excluded unless explicitly reauthorized. Do not convert assumptions into requirements without labeling them.
','ab9ff7eca9f64c51319489566c21cafbc20c60a0bd13801d248d3d45182398a5','["Problem statement", "Target user and context", "Evidence and confidence", "Desired outcome", "User journey", "Solution and alternatives", "Functional requirements", "Non-functional requirements", "Permissions and privacy", "Acceptance criteria", "Analytics and success metrics", "Dependencies and rollout", "Risks and non-goals"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
INSERT INTO public.seo_studio_skill_versions(slug,version,name,enabled,agents,instructions,original_sha256,sections,criteria,reason,created_by) VALUES('yaarzo-product-analytics',1,'Product Analytics',true,ARRAY[1,2,3,5],'---
name: yaarzo-product-analytics
description: Define event tracking, funnels, cohorts, retention and product health metrics for Yaarzo.
---

# Yaarzo Product Analytics Skill

## Mission
Create trustworthy measurement that connects acquisition and product behavior to meaningful user outcomes.

## Measurement principles
- Define events before implementation.
- Use consistent names and documented parameters.
- Avoid collecting message contents, passwords, tokens or unnecessary personal data.
- Track stable internal identifiers only where lawful, necessary and access-controlled.
- Respect consent, privacy notices and applicable laws.
- Prevent duplicate events and client-only manipulation of critical metrics.
- Every KPI needs an owner, definition, time window and decision rule.

## Suggested event taxonomy
Use lowercase snake_case, object_action naming:
- `signup_started`
- `signup_completed`
- `onboarding_step_completed`
- `profile_completed`
- `chatroom_viewed`
- `chatroom_joined`
- `chatroom_left`
- `message_send_started`
- `message_sent`
- `message_delivery_failed`
- `dm_started`
- `friend_request_sent`
- `friend_request_accepted`
- `post_created`
- `community_joined`
- `notification_opened`
- `report_submitted`
- `search_performed`

Do not send message text, private-room names, email addresses, phone numbers, access tokens or other sensitive content as analytics parameters.

## Core product metrics
- Acquisition: visits, signup starts, signup completion, channel/source.
- Activation: profile completion, first room joined, first meaningful interaction.
- Engagement: active days, sessions, meaningful actions, repeat room participation.
- Retention: D1, D7, D30 cohort retention; returning active users.
- Social graph: accepted friend requests, reciprocal interactions, community participation.
- Reliability: WebSocket connection success, reconnect rate, message send failures, delivery latency, event duplication.
- Safety: reports per active user, moderation response time, block/report usage (aggregate carefully; do not expose report contents in analytics).
- SEO: organic landing visits, engaged visits, signup contribution by landing page.

## Workflow
1. Inspect current analytics stack and existing event implementations.
2. Create an event dictionary with trigger, owner, parameters and privacy classification.
3. Define funnel steps and activation event with product stakeholders.
4. Define cohorts and retention behavior precisely.
5. Validate events in test/debug mode and check duplicates, missing parameters and consent behavior.
6. Build dashboards with trends and segment filters.
7. Interpret changes against release dates and acquisition mix.
8. Recommend one concrete action per material insight.

## Dashboard layers
- Executive: 5–7 directional metrics.
- Product health: acquisition, activation, engagement, retention, reliability and safety.
- Feature: adoption, depth, repeat use and outcome correlation.

## Guardrails
Never fabricate metrics. Distinguish measured values from estimates. Do not claim a feature caused a metric change without a suitable experiment or credible causal evidence. Avoid vanity metrics such as total signups without activation and retention context.
','5cbd160d59b1a3e4ed8b06f6df9237b39efb021def984a272899234ff1668177','["Event dictionary", "Funnel and activation definition", "Cohorts and retention", "Validation and consent", "Dashboard metrics", "Insights and recommended actions", "Unavailable measurements"]'::jsonb,'["Required output sections are complete", "Claims have evidence or are explicitly unavailable", "Scope and privacy guardrails are preserved"]'::jsonb,'Original uploaded pack','00000000-0000-0000-0000-000000000000') ON CONFLICT (slug,version) DO NOTHING;
COMMIT;
