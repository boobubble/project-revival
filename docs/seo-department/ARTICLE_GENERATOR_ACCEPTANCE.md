# SEO Studio article-generator extension

## Delivery and safety boundary

SEO Studio now defaults to the simple Article Generator. Provider settings, Skill Library, campaigns and human reviews stay prominent; all original advanced department sections remain available. No production database writes or schema changes, secret changes, production AI calls, publication, deployment or infrastructure activation were performed during implementation.

This is an extension of the current system, not a replacement. End-to-end production acceptance remains incomplete until a configuration administrator supplies approved provider configuration and exercises the workflow. Dependent stages deliberately pause for existing human review; fully unattended seven-agent execution is not implemented because it would bypass the current contracts.

## Existing architecture reused

- Existing Supabase Auth and SEO administrator authorization; private provider settings additionally require `system_is_config_admin`.
- `seo_studio_command` campaign/record/pipeline/deliverable/decision actions, `seo_studio_snapshot` and registry reads.
- Existing ordered pipeline: agents 2, 3, 4, 5, 7, 6, 1, including same-campaign Completed dependencies.
- `seo_studio_begin_skill_run` and `seo_studio_finish_run`, seven installed skills, exact versions/checksums, frozen task/campaign inputs, original governance and generated-evidence demotion.
- Existing `system_integrations`, encrypted `system_secret_store` and optimistic-version/audited `system_commit_configuration` for provider model settings. New identifiers are `seo_article_openai` and `seo_article_anthropic`; no additional tables or RPCs.
- Existing exact-version independent audit, Director verification and completion before CMS draft handoff; CMS publication remains separate.
- Existing Lovable AI / OpenAI web-search route remains the default for unrelated campaigns; ChatGPT MCP configuration is unchanged. An article's frozen campaign objective locks its direct provider/model across advanced execution entry points too.

## Interface and workflow

- Required topic, content type, country (India default), language (English default), optional target URL, explicit OpenAI/Anthropic and compatible approved model selectors.
- Status distinguishes Not Configured, Not Tested, Connected and Connection Error; configured keys do not imply tested connectivity.
- One Generate request validates configuration first, creates a saved campaign and recipe, assigns the existing linked pipeline and executes eligible assignments sequentially. It never marks model output Approved, Verified or Completed.
- Dependencies, active/unknown runs and previously reviewed/completed work prevent automatic replay. Continue resumes only eligible assignments. Partial setup returns the saved campaign identity rather than blindly creating another campaign.
- The workspace combines saved stage statuses, the writer deliverable, editable article/headline/SEO title/meta description, retained specialist notes and raw provenance/skill/quality records.
- Save Draft uses the existing exact-version deliverable command; SEO editor fields are encoded in that same versioned deliverable. Copy handles unavailable clipboard access explicitly. Request Revision records the existing human revision decision before another eligible run.
- Approve for CMS Handoff opens the existing human review screen; it does not approve anything on click. Original CMS handoff enforcement remains unchanged.

## Direct-provider adapters

Both adapters run only on the server against fixed provider origins. No browser keys, arbitrary endpoints or silent provider fallback.

- OpenAI: official `/v1/responses`, structured JSON schema, native `web_search`, at most three tool calls, actual citations/search-source extraction, completed/refusal validation; `store:false` request flag.
- Anthropic: official `/v1/messages`, `output_config.format`, required output budget, basic `web_search_20250305` with three uses, actual search-result/citation extraction and terminal-stop/search-error validation.
- Authenticated `/v1/models` tests intersect the server-approved model list with the returned catalog; no model names are hardcoded. Catalog tests do not charge for article generation or establish inference/tool compatibility.
- API errors expose the actual HTTP category/status, never raw provider bodies that could echo keys or content. Network-ambiguous inference is saved unknown; no automatic replay or cross-provider fallback.
- Actual provider/model, agent, run/task IDs, date, sources, skill versions/checksums, safeguards and acceptance status are saved in run output. The pre-existing `seo_studio_runs.model` column still carries its legacy default; Studio displays actual saved research metadata for direct runs. Updating that legacy column requires a separately approved RPC change, not an unauthorized direct table write.

## Administrator configuration

No key was supplied or changed in this request. Secret inventory exposed names only; neither direct-provider key was present in the listed project secrets.

| Provider | Server secret | Optional hosting approved-model list | Optional hosting default |
| --- | --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` | `YAARZO_OPENAI_MODELS` | `YAARZO_OPENAI_DEFAULT_MODEL` |
| Anthropic | `ANTHROPIC_API_KEY` | `YAARZO_ANTHROPIC_MODELS` | `YAARZO_ANTHROPIC_DEFAULT_MODEL` |

1. A configuration administrator adds a provider key in Project Settings → Secrets / the actual hosting environment, or explicitly saves it in the existing Integrations → Security & API Configuration encrypted secret manager.
2. Hosting keys take precedence over encrypted keys. Replacing an encrypted key never overwrites a hosting key.
3. In SEO Studio → AI Provider Settings, enter exact compatible model IDs and select a default. The replacement checkbox explicitly authorizes only model settings. Existing keys, other providers and Lovable AI settings stay untouched. Stale versions reject rather than overwrite.
4. Saved provider model settings take precedence over optional hosting lists; without saved settings, lists are comma-separated exact IDs and the default must be a member.
5. Approve only models that support the implemented structured-output and native-search payload. Test provider connections, then perform a separately authorized controlled inference test. Discovery alone does not prove those capabilities.
6. Existing owner-enabled execution and human review rules still apply. No execution setting was changed by this work.

No `VITE_` secret is used. The existing `APP_CONFIG_ENCRYPTION_KEY` remains unchanged.

Official references consulted: [OpenAI model discovery](https://developers.openai.com/api/reference/resources/models/methods/list/), [OpenAI Responses](https://developers.openai.com/api/reference/resources/responses/methods/create/), [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [Anthropic Models](https://platform.claude.com/docs/en/api/models/list), [Anthropic Messages](https://platform.claude.com/docs/en/api/messages/create), [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [Anthropic web search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool).

## Verification

- Read-only live inspection confirmed existing pipeline ordering, review/dependency enforcement, installed skill-run wrapper, versioned configuration RPC, task initial status and administrator-only table read policies. No SQL was applied.
- Focused provider, pipeline, editor, settings and all-agent direct-execution tests use isolated mocks, never production AI requests.
- Live browser checked the default Article Generator navigation and signed-out denial at `/admin/seo-studio`.
- Actual article UI compiled into an isolated browser fixture: Anthropic selector/model/brief submission, exact-version article and SEO edits, explicit model-replacement consent, and no horizontal overflow at 1280×1800, 770×585 and 390×844. These are not authenticated live acceptance.
- Full application regression suite: **142 files / 1,101 tests passed** (`bun run test --maxWorkers=2`). Latest platform compilation: **build OK**. Existing non-failing React act/router warnings remain in unrelated tests. No separate production deployment/build acceptance is claimed.

## Remaining limitations and acceptance work

- Supported administrator session minting is unavailable for this user-managed Supabase project. Real authenticated saves/reloads, secret-manager integration, provider model/default saves, live seven-agent work and CMS handoff were not exercised.
- No actual direct provider key, live model discovery, invalid-key request, native search or production inference was tested. Mocked request/response coverage is not operational certification.
- Providers return a buffered terminal response before adapting to the existing execution loop; long articles/native tool calls still need controlled hosting-duration acceptance. There is no durable background worker or streaming article preview.
- Stage progress refreshes after the user-triggered request, not as live per-agent streaming telemetry. Human review can require multiple Continue actions.
- Original specialist/skill output contracts remain intact. The writer's generated SEO recommendations remain in its deliverable; standalone SEO editor fields are manual until edited, not automatically extracted from free text. Quality reports are retained findings, never fabricated scores.
- Model catalogs are bounded to the returned page; missing IDs remain unavailable, not substituted. Administrator approval plus a real compatibility test is necessary.
- The target URL is saved as context, not fetched automatically. Recommended URLs, schema and images are only recommendations; no images, website setting changes or publication are performed.
- If the owner chooses fully automated internal handoffs, a separate design/approval of orchestration and review semantics is required. Current human approval gates are deliberately retained.

## Files

- UI: `src/components/seo-studio/article-generator.tsx`, `src/components/seo-studio/studio.tsx`.
- Workflow/contracts: `src/lib/seo-studio/article.ts`, `article.server.ts`, `article.functions.ts`, `providers.server.ts`, `studio.server.ts`, `schemas.ts`, `research.ts`.
- Secure settings: `src/lib/system/article-provider.server.ts`.
- Tests: six `src/test/seo-article-*.test.*` files and the existing `seo-studio-ui.test.tsx` mock extension.
- Tracking: `roadmap.md`, `AGENTS.md`, this report; existing SEO Department project memory updated with owner requirements.
