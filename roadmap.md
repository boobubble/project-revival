# Current tasks
- Decided: keep the existing Supabase project (connected). No move to Lovable Cloud.
- Waiting on user: APP_CONFIG_ENCRYPTION_KEY (same value as the previous hosting); the user declined the secret form once, so ask before opening it again; CHAT_GATEWAY_TICKET_SECRET only if guest gateway access is ever enabled; the glossy logo image file.
- Not yet checked: signed-in flows (chat, social, games, admin) in preview; needs a real account sign-in.
- Cutover: publish, then add the new address to Supabase auth redirect URLs and to the chat gateway's allowed origins.
- WebSocket release documents synchronized with the npm package; release ZIP in Files. Hosted acceptance, isolated-Supabase SQL and VPS work remain external and unauthorized here.
- Earlier project notes: docs/previous-roadmap.md. Ledger: .lovable/migrate-external-project/ledger.json.
