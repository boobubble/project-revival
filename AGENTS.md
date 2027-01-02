<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture
- Keep the imported TanStack Start app and its existing user-managed Supabase (connected to this project; `src/integrations/supabase` is generated, app-owned access lives in `src/lib/system`); source public configuration is retained, and privileged Supabase credentials come from the connected project's `SUPABASE_SERVICE_ROLE_KEY`, with `YAARZO_SUPABASE_SERVICE_ROLE_KEY` as an optional override, because managed prefixes cannot be set manually.
- Keep `services/chat-gateway` as an external Node service, separate from multiplayer and public gateway consumers; authorize every target/write/fanout with existing Supabase contracts and preserve same-ID Supabase fallback until hosted acceptance, because the web worker cannot host this long-lived service or prove activation from HTTP health.
- System configuration belongs in `src/lib/system`: verify the caller with `system_is_config_admin` before any privileged read or write, keep secrets AES-GCM encrypted and expose only explicit public runtime fields; production Supabase binding remains hosting-managed to avoid cross-project account/data loss.

- Installation modes and first-run checks live in `src/lib/system`; independent builds use an app-owned Supabase adapter through the exact Vite alias, never generated-file edits or LIVE fallback, because customer credentials must remain isolated. Only explicit public installation booleans may be read without configuration-admin authorization.

- Independent database DDL uses the private scoped Supabase Management API transport in `src/lib/system`, never service-role REST or the LIVE target; packaged SQL must pass checksum/dependency checks and unresolved definitions block execution. Initial-role bootstrap requires a confirmed authenticated user matching the private hosting owner ID and an atomic database lock because public signup is not installation ownership.

- Device leases and device-presence reads run only when both the database-owner switch `chat_device_settings.enabled` and the app's gateway chat activation are on (`src/lib/chat/device-presence.ts`); the SQL functions must stay inert or fail (never return empty) while off, because applying a migration must not change presence for existing or cached clients.
- Chat receipt/presence SQL drafts stay under docs/websocket/sql, never auto-applied; authenticated RPCs own durable device receipts and expiring per-tab leases, because socket writes and process-local maps cannot establish recipient receipt or mixed-transport presence.

- Portable gateway releases use environment-only configuration and a separate community-chat installer; Admin probes verify authentication without leases or configuration writes, because buyer hosts and LIVE activation must remain isolated.
- Portable gateway production installs use Node 22+ and `npm ci --omit=dev` with the committed npm lockfile; Bun is not an installation prerequisite, because buyer hosts need a standard reproducible Node/npm setup.

- SEO CMS lives in `src/lib/seo` and `src/components/seo`; every write goes through an admin-checked `seo_*` SECURITY DEFINER database function called as the signed-in user, tables have no browser write grants, and visitors read only through `seo_get_public_content`, `seo_list_public_content` and `seo_public_sitemap`, because approval must be bound to an exact revision inside one transaction and never to anything the browser sends.
- Published SEO images are copied to the private `seo-media-public` bucket and served by `/api/public/seo-media/$`; originals stay in `seo-media-private`, and every anonymous download must first pass the database's exact-published-revision authorization check and fail closed on errors, because an orphaned storage object must never become public.

- SEO Studio lives in src/lib/seo-studio and src/components/seo-studio; governance.ts defines both runtime instructions and exported documents. Admin-checked RPCs own durable tasks/runs/registers; execution starts off, and CMS handoff creates only an existing-CMS draft, because research approval must never imply publication.

- Authenticated remote MCP lives in src/lib/mcp with the official mcp-js TanStack plugin; require OAuth client claims and caller-scoped administrator authorization for every tool, and keep publish requests separate from human CMS publication, because external assistants must not bypass existing permissions or version approvals.

- Keyword management stays in `src/lib/seo` and `src/components/seo`; public caller-checked wrappers delegate to non-exposed `seo_keyword_private` helpers, and exact-version review plus immutable evidence history govern the approved bank, because keyword approval must not grant CMS publication or conflicting URL ownership.

- Account entry stays in `src/lib/auth` and shared registration UI; resolve username credentials only in no-store server functions, retain Supabase Auth and caller-checked preference wrappers, and stage signup avatars privately with email-bound HMAC proofs until verified-owner completion, because public names and unverified uploads must never expose recovery emails or bypass account ownership.

- Administrative catalog/role/overview/activity/security services stay in `src/lib/social` behind caller-checked public invoker wrappers and non-exposed `yaarzo_admin_private` helpers; versioned records, transactional audits and last-admin locking prevent stale writes and lockout.

- Guest gateway admission and receipts remain separate from member JWT RPCs: service-verified HMAC tickets consume durable nonces and revalidate guest sessions; both application and database activation gates stay required, because reconnects and mixed devices must not authorize posted identities or implicitly activate production.
- Private database backup tooling lives in services/platform-backup as a Node/PostgreSQL-client host utility, never in web-worker subprocesses; restore creates only fresh local isolated databases and verifies archives/constraints, because production data must never be overwritten for acceptance.

- Guest account conversion stays in src/lib/auth and chat_private.guest_account_links; require a verified account and the HTTP-only guest bearer, retain message/conversation identities and restrictive permissions, and make legacy claim paths delegate to it, because signup must not grant another guest's history or bypass restrictions.
- Skill Library public RPCs use postgres-owned SECURITY DEFINER boundaries with fixed search paths and the existing caller admin check; private invoker helpers grant no browser access, because the protected admin helper must stay non-executable by authenticated callers.

- Article generation extends existing Studio campaigns/tasks/runs and reviewed dependencies; direct OpenAI/Anthropic adapters lock the choice in frozen campaign inputs and secure model configuration reuses system integrations, because simplified UI must not introduce a parallel orchestrator, provider fallback or approval bypass.

- AI Social Engine lives in src/lib/ai-social and src/components/ai-social; private durable contracts reserve budgets before calls, bind consent and completion to the verified actor, and reuse canonical chat/social writes. ScaleMax SEO remains explicitly gated inside existing Studio runs; prepared development SQL is never auto-applied to LIVE, because independent provider selection must not bypass privacy, reviews or production activation.

- AI Chatroom Members extends canonical chat under `src/lib/ai-chatroom` and `src/components/ai-chatroom`; private prepared SQL owns global leases, event claims and budget reservations, with a separate opt-in worker process using existing provider adapters, because web requests cannot host continuous presence and production activation needs explicit authorization.
