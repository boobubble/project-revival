# Current tasks
- Decided: keep the existing Supabase project (connected). No move to Lovable Cloud.
- Encryption key: APP_CONFIG_ENCRYPTION_KEY was saved by the user on 2026-12-21 and is readable by backend code, but verification FAILED: the saved value is not accepted by the app's format check (exactly 64 hexadecimal characters, i.e. 32 random bytes), so no encrypt/decrypt round-trip could run. Waiting on user: replace the value in Secrets with a 64-hex-character key, then re-run the round-trip check. Do not generate or rotate it unasked. No encrypted rows exist in the database, so no data depends on any earlier value.
- Waiting on user: the glossy logo image file; CHAT_GATEWAY_TICKET_SECRET only if guest gateway access is ever enabled.
- Not yet checked: signed-in flows (chat, social, games, admin) in preview; needs a real account sign-in.
- Cutover: publish, then add the new address to Supabase auth redirect URLs and to the chat gateway's allowed origins.
- WebSocket release documents synchronized with the npm package; release ZIP in Files. Hosted acceptance, isolated-Supabase SQL and VPS work remain external and unauthorized here.
- Earlier project notes: docs/previous-roadmap.md. Ledger: .lovable/migrate-external-project/ledger.json.
