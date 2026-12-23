# ChatGPT-powered SEO Department — implementation and acceptance

## Result and boundaries

The existing seven-agent Studio now has an authenticated remote MCP server and an OpenAI Responses web-search fallback. No Agent 08, duplicate CMS, new publishing system, autonomous execution, website remediation, or live publication was added. The prior chatroom Studio displayed hard-coded keyword volumes, fictional competitors and progress; that entry now links to the existing private administrator workspace rather than presenting simulated results.

Supabase Auth and the existing database were already connected. No new auth service was enabled. The official MCP SDK and Vite plugin generate `/mcp` and `/.well-known/oauth-protected-resource`. Manifest extraction succeeded with eight tools. Generation is not deployment or proof of a ChatGPT connection.

## Remote ChatGPT tools

All tools require an OAuth token with a client claim and caller-scoped platform-administrator authorization. Missing, invalid or password-session tokens do not establish an MCP connection. No service-role token is used by MCP tools; existing RLS and admin-checked functions remain authoritative.

| Tool | Outcome |
| --- | --- |
| connection_status | Confirms the current authenticated MCP request only; does not start research |
| get_site_plans | Bounded Site Plans, assignments, evidence, audit deliverables and decisions |
| get_approved_research | Keyword/competitor deliverables with an exact-version Director approval on the returned page |
| save_research_evidence | Appends source URLs, research date, confidence, agent/task/version and classification to existing research registers |
| submit_content_revision | Saves a task deliverable as a new version requiring fresh review |
| submit_cms_draft | Uses the existing CMS handoff and returns the existing draft on repeat |
| get_cms_draft_status | Retrieves existing draft, preview document, approvals and publishing history |
| request_publishing | Checks exact CMS revision/checksum eligibility and records a human publishing request; never approves or publishes |

Remote research provenance is explicitly caller-reported. The research-save tool verifies the submitted campaign, specialist and input version against the actual task. It never treats a source URL or ChatGPT claim as independent verification.

## In-app OpenAI research

`runStudioAgent` remains administrator-only and the database execution gate stays OFF. The existing model `openai/gpt-6.1-sol` was retained, workspace eligibility confirmed, generated contracts refreshed and the official Responses `web_search` tool added. This is an API fallback, not proof of a ChatGPT subscription or connection.

Runs receive the saved assignment and bounded completed dependency deliverables. Native search-call sources and citation annotations are saved separately from model-written evidence. Outputs retain run/task/agent IDs, input/output versions, research date, provider/model, search calls, source URLs, status, error and retry policy in the existing run output JSON; campaign identity remains in saved run inputs. No new content tables are required. Generated verified/reported claims remain unverified until independent review. Missing traffic, volume, ranking and backlink metrics must be reported unavailable.

Only a completed response is parsed and saved as a deliverable. Incomplete/refused/filtered output is discarded. Stream events are consumed to completion; the app does not automatically replay inference. Unknown outcomes remain locked for investigation. Structured error IDs and recovery information are preserved without credential values or provider prompt echoes.

## CMS and governance

A successful migration wrapped the existing command function without replacing its original authorization, lifecycle, version or CMS implementation. CMS handoff now requires:

1. Agent 07's current writer task version.
2. Agent 06's exact-version Reviewed decision.
3. Agent 01's exact-version approval and nonempty verification.
4. Completed status before handoff.
5. Existing CMS creation, idempotent draft reuse, and zero implicit CMS approvals.

CMS preview reads the real saved document; approval counts, actor/timestamp publishing history and the public URL are read from existing CMS records. Only published content shows a public link. Final publication is still a separate administrator action in the existing CMS, whose exact-revision/checksum and stale-approval safeguards were not weakened.

The live Director rules from the preceding task had not been recorded in the repository's migration files. A read-only catalogue fixture now lets isolated tests reproduce those existing rules. It is a test fixture, not an installer or an instruction to apply SQL again.

## Configuration still required

The direct Supabase OAuth discovery endpoint returned `feature_disabled` during this turn. The UI therefore reports **Not Connected**, not a simulated connected state. The consent route holds its authorization ID while signing in with an existing account and handles missing IDs, loading, failed decisions and denial safely.

Republish with the existing healthy Supabase connection. The platform's supported publish setup enables OAuth 2.1/DCR, sets `/.lovable/oauth/consent` and synchronizes the Site URL. After publishing, confirm OAuth discovery returns JSON with the direct issuer. If it remains disabled, reconnect the existing Supabase connection and republish, or enable OAuth 2.1/DCR in that project's auth settings with the public Site URL and consent path.

In ChatGPT's supported custom MCP connection settings, add the published `/mcp` address with OAuth. Workspace permissions and product availability still apply. Call `connection_status` after authorization; only its actual success verifies an authenticated operational request. A ChatGPT subscription does not itself grant API credentials. No additional private API key was requested for the Lovable AI fallback.

Official references consulted:
- https://developers.openai.com/api/docs/guides/custom-mcp-server
- https://developers.openai.com/api/docs/guides/tools-connectors-mcp
- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt?silentLogin=done

## Verification

- Final full regression suite: 97 files, 706 tests passed; focused suite: 66 tests passed.
- Isolated database tests: 27 passed, including Agent 06 audit, Agent 01 verification, stale versions, draft deduplication, authorization and immutable history.
- Changed integration-file lint: no errors or warnings.
- Latest platform compilation: build OK.
- Chromium: private Studio signed-out gate, missing-ID consent failure, preserved authorization/sign-in form, anonymous MCP 401, invalid bearer 401 and OAuth metadata 200.
- Official manifest extraction: 8 tools, OAuth issuer, required client claim.
- Live read-only checks after migration: execution false; campaigns, runs, CMS content and publications all zero; anon cannot execute command; authenticated cannot execute the private wrapper; authenticated may call the admin-checked public command.
- Prior commit `9c5bcbe` is an ancestor of GitHub main `5dab9fe83d2f5d2aa2ac01616cf0a461e73dab24`, confirmed this turn. A later read confirmed GitHub main at `5ccd1c26b9d14197291827fe241ab120bb82d4bf`, which includes the earlier changes. Sync of this turn’s final commit is not established by either check.

Not verified: a real ChatGPT connection, live administrator approve/deny consent, live AI search, a real CMS handoff or public publishing. No such operations were represented as successful. Final production build passed after the stream-contract correction; latest platform typecheck also reported build OK.

The migration reported 78 pre-existing security notices (12 no-policy informational notices, 3 public-function notices, 62 signed-in-function notices and disabled leaked-password protection); no new notices were attributed to this change. They were not modified as part of this task.
