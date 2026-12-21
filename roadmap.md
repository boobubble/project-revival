# Current tasks
- Decided: keep the existing Supabase project (connected). No move to Lovable Cloud.
- Encryption key: searched 2026-12-21, original APP_CONFIG_ENCRYPTION_KEY not found in any reachable source (project secrets, archive, project files, database; no Vercel or GitHub connection exists). The database has never held an encrypted integration secret (system_secret_store: 0 rows ever inserted), so nothing depends on the old value. Waiting on user: either enter the old key through the secure form, or approve creating a fresh one; do not generate one unasked.
- Waiting on user: the glossy logo image file; CHAT_GATEWAY_TICKET_SECRET only if guest gateway access is ever enabled.
- Not yet checked: signed-in flows (chat, social, games, admin) in preview; needs a real account sign-in.
- Cutover: publish, then add the new address to Supabase auth redirect URLs and to the chat gateway's allowed origins.
- WebSocket release documents synchronized with the npm package; release ZIP in Files. Hosted acceptance, isolated-Supabase SQL and VPS work remain external and unauthorized here.
- Earlier project notes: docs/previous-roadmap.md. Ledger: .lovable/migrate-external-project/ledger.json.
