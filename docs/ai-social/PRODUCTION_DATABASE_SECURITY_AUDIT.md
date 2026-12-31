# AI Social Engine prepared-database security audit

## Scope and decision

This document records the corrected prepared installer review. The correction changed only the prepared SQL, rollback SQL, related application source/tests and documentation. **No SQL was executed against the connected LIVE database, no contracts were installed, no secrets or environment values changed, and no AI request, scheduled job, publication or deployment was triggered.**

The installer is intentionally **one-shot and non-idempotent**. It must be applied once as `postgres` to an isolated development database first. An existing `ai_social_private` schema aborts the transaction with `ai_social_already_installed`; it is never silently upgraded or overwritten.

## Corrections in this revision

| Area | Enforcement in the prepared installer |
| --- | --- |
| DM privacy | The requesting member and every other conversation member must have current explicit enabled consent before a DM run starts. History also filters each sender by current consent. Completion rechecks both sides before delivery. A revoked or absent consent suppresses delivery; participation alone is never consent. |
| Restricted-member opt-out | Consent revocation requires a valid account but does not call the moderation restriction gate. Enabling or generating AI still requires the normal unrestricted-member checks. Disabling always clears automatic replies. |
| AI Friend names | Persona names remain up to 40 characters, while the stored sender label uses at most 35 name characters plus ` · AI`, respecting the 40-character message sender limit. |
| Failed delivery | Friend/DM delivery exceptions resolve the run as `failed` with `delivery_failed`, retain measured provider cost, and expose a retryable result. A failed source no longer blocks a new request ID; running, completed and unknown outcomes still prevent duplicate replies. No automatic replay is introduced. |
| Definite provider rejection | A definite rejection resolves as `failed` and sets cost to zero, releasing the reservation from budget calculations. Ambiguous outcomes remain `unknown` with the reservation retained and must not be replayed automatically. |
| Member authorship | Exact-version approval still belongs to an administrator. The publish helper temporarily binds only the canonical `social_execute` call to the draft's original member, restores the administrator's JWT subject immediately afterward, and leaves the audit actor as the administrator. It does not accept a browser-supplied author. |
| Draft length | Draft bodies are limited to 4,974 characters so the 26-character AI review label plus newline fits the existing 5,000-character feed/poem limit without truncation. |
| Audit immutability | Update, delete and truncate triggers reject changes to `ai_social_private.audit`, including attempts by privileged roles. Audit records remain available for the prepared non-destructive rollback. |
| Least privilege | Browser roles have no private schema/table/function access. `service_role` has no private table grants and can execute only the service-only completion and scheduled-entry functions; those functions run as their postgres owner. No application code reads the private tables directly. |
| Configuration administration | Master-switch, provider configuration and schedule changes require `system_is_config_admin()` in the database and the corresponding server-side configuration-admin check. Persona administration and administrative read views retain the existing platform-admin boundary. |
| Rerun and rollback | Installation aborts if the private schema already exists. Rollback requires an explicit local confirmation setting, postgres ownership and no running runs; unknown outcomes are preserved for later review. It disables features, removes public RPCs and preserves private records; it does not cascade or delete history. |

## Authorization matrix

- `anon`: no AI Social functions or private objects.
- `authenticated`: `ai_social_snapshot`, `ai_social_command`, `ai_social_begin` and `ai_social_due`, subject to the function's caller checks. No direct private table or private-function access.
- `service_role`: `ai_social_finish` and `ai_social_scheduled_begin` only. No direct private table access is required or granted.
- `postgres`: installation/rollback owner and SECURITY DEFINER function owner. This is not a browser role.

## Foreign-key and maintenance precautions

The installer adds foreign keys from private records to existing `profiles`, `chat_conversations`, `chat_messages`, `social_entries` and `personas`/`configs`. Creating those constraints can briefly take locks on the referenced tables. Use a maintenance window for a separately authorized installation, keep the transaction short, do not concurrently delete referenced rows, and verify lock behavior on a development copy. The new foreign keys can restrict hard deletion of referenced rows; this is intentional and must be included in rollback/retention planning.

The prepared rollback preserves private tables, so it does not remove those foreign keys. Full physical removal is deliberately not included; a separate reviewed data-retention decision would be required.

## Separately authorized LIVE installation steps

1. Obtain explicit owner authorization for the specific LIVE installation. Until then, use only an isolated development copy.
2. Export/backup the target and confirm the existing chat/social helper signatures, `postgres` ownership, `system_is_config_admin()` behavior and current lock/maintenance window.
3. Review the exact prepared SQL and checksum it. Run it once as `postgres` with an error-stop client; do not rerun it as an upgrade and do not substitute a service-role REST call.
4. Verify RLS, function ownership/grants, both-party consent denial/revocation, failed-delivery retry, exact-version authorship and immutable audit behavior on the development copy before considering LIVE.
5. For an authorized LIVE run, use the same reviewed file during the maintenance window, then verify that all features remain disabled and no provider request is made. Configuration of provider keys, models, prices, budgets and scheduler activation are separate owner actions.
6. If rollback is later authorized, resolve running runs, set `ai_social.rollback_confirmed=disable-and-preserve` for that controlled session, and run `AI_SOCIAL_ROLLBACK.sql` as `postgres`. Keep the private records for audit; do not interpret rollback as deletion of AI-created chat/feed rows.

## Remaining acceptance boundaries

This revision does not prove live provider compatibility, live model availability/pricing, authenticated hosted saves, multilingual moderation, actual scheduler delivery or production activation. Those require separate development/hosted acceptance and explicit authorization. Human review, exact-version approval, draft-only publication gates and existing ScaleMax/OpenAI/Anthropic provider separation remain unchanged.
