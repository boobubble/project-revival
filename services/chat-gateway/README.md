# Yaarzo independent chat gateway

Separate Node service; defaults to loopback port 3002. Production route `/chat`; `/secure-test` compatibility retained. Existing public port 3001 consumers and the separate multiplayer Socket.IO service are not replaced.

Set private `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, exact `CHAT_ALLOWED_ORIGINS`, optional `HOST`, `PORT` and `CHAT_PATH`. Guest transport defaults off. No guest-ticket secret is required for registered-user startup. Guest authentication is hard-disabled for this controlled-testing source, even if an old environment flag is set.

Requires Node.js 22+ and npm; Bun is not required. For development and the complete test suite, run `npm ci`, `npm test`, then `npm start`. For a production-only dependency installation, run `npm ci --omit=dev`. The committed `package-lock.json` is mandatory for reproducible installs.

`/health` is liveness; `/ready` checks prepared schema/RPC privileges and database dependencies, not complete feature acceptance. Preserve Supabase history, Realtime and same-ID send fallback. Do not enable application delivery based only on an HTTP health result.

See `docs/websocket/` for architecture, protocol, authentication, deployment and actual test status. Templates under `deploy/` are prepared only and must be reconciled with the actual VPS; they have not been deployed.

This revision requires the additive receipt/presence SQL under docs/websocket/sql on a separately authorized isolated database. It was not applied to LIVE. Durable receipt state uses delivery.js and authenticated user RPCs; see the current source-gap final report before any controlled testing.

## Portable package

Environment-only bind, Supabase, origin, path and JWT-mode configuration; no domain or Supabase project ID is embedded in the gateway runtime. Read-only protocol-3 Admin probes are separate from chat authentication leases. See guides/INSTALLATION.md (diagram/setup), UPGRADE.md, ROLLBACK_UNINSTALL.md, TROUBLESHOOTING.md and SECURITY.md. New scripts manage only community-chat.service; the older Yaarzo templates remain untouched. Docker support is prepared and must be startup-tested on a Docker-capable host.
