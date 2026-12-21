# Portable gateway installation

## Architecture
```text
Buyer HTTPS application / Admin WebSocket Setup
        | approved host health + read-only authenticated socket check
        v
Dedicated WSS hostname (DNS + TLS + Nginx)
        v
Standalone Node 22+ gateway (Linux systemd OR Docker, one instance)
        | verified Supabase JWT / online account / target authorization
        v
Installation-specific Supabase (canonical messages, RLS, receipts, leases)

Application ---- existing Supabase Realtime / same-client-ID fallback
Multiplayer --- its independent Socket.IO service (never merged)
```

After extracting the distributable, run commands from `services/chat-gateway/`. The sibling `docs/websocket/sql/` directory contains the unapplied SQL used by disposable tests.

## Prerequisites
- Full Yaarzo application schema and chat RPCs on the installation's own Supabase. This package is not the full app/database installer.
- The separately reviewed additive receipt/presence SQL in `sql/` is PREPARED ONLY, never automatically executed. Applying it activates nothing: its `chat_device_settings.enabled` switch starts OFF and only the database owner can turn it on; until then `/ready` stays 503 and no lease or receipt is written. A guarded rollback script sits beside it. It depends on existing chat/profiles tables and functions. Verify grants, RLS and all dependencies on an authorized isolated installation first. Do not run it on Yaarzo LIVE.
- Node 22+ and npm, Linux VPS with root/systemd, curl, outbound HTTPS to that Supabase and its JWKS/Auth endpoints. Bun is not required. Keep `package-lock.json` beside `package.json`; production installation uses exactly `npm ci --omit=dev`.
- A gateway hostname, DNS to the gateway host, valid TLS certificate, Nginx (or equivalent proxy), app origin on its exact allowlist. Keep Node's port loopback-only.
- Private environment file outside release source, root-owned mode 0600. Fill `.env.example` locally; never put service-role credentials in the browser, repository, download bundle or logs.

## Admin setup
Open `/admin/integrations?tab=websocket` as an explicitly authorized configuration administrator. Detect Domain suggests `ws.<application-host>/chat`; it does NOT create DNS, infer the registrable domain or provision hosting. Edit URL and HTTPS Health Endpoint for any separate hostname or same-host path. Download the portable package and credential-free environment template.

Server-side health checks permit only configured installation hosts and `YAARZO_INTEGRATION_ALLOWED_HOSTS`; set that hosting allowlist before testing a new destination. This prevents arbitrary server-side URL requests. Set `VITE_YAARZO_CHAT_GATEWAY_URL` for an independent build if desired; an unconfigured independent installation has no Yaarzo gateway fallback. Supabase and multiplayer settings remain separate.

Connect / Reconnect verifies HTTPS health, then sends the signed-in administrator's access token ONLY to that approved gateway. The protocol-3 diagnostic verifies JWT and online account without leases, messages, receipts, configuration/audit writes or activation. It intentionally disconnects immediately. Old gateways cannot report success. Last success is session-only; hosted multi-account acceptance is NOT inferred.

## Generate a plan (no deployment)
```sh
node scripts/configure.mjs /private/gateway.env ws.example.com /tmp/new-gateway-plan
```
The parser rejects duplicate fields and shell interpolation, and never evaluates environment text. Output contains only public endpoint/origins/bind settings and an Nginx snippet. Existing output files are not overwritten.

## Linux systemd installation
On the authorized new gateway host, inspect the scripts first, then:
```sh
sudo chmod 600 /private/gateway.env
sudo bash scripts/install.sh --apply /private/gateway.env ws.example.com release-1
```
The script manages ONLY `community-chat.service`, `/opt/community-chat` and `/etc/community-chat.env`. It validates configuration first, installs a locked release, runs unprivileged Node, checks `/health` and `/ready`, and restores a previous release if startup fails. It never runs SQL, modifies app feature flags or alters existing Yaarzo/multiplayer services. Private credentials are kept separately. Existing differing environment credentials require a separately handled rotation, not silent replacement.

Place the generated Nginx snippet inside the dedicated hostname's existing valid TLS server block. Inspect conflicts, run `nginx -t`, and reload only on the authorized host after validation. DNS/certificate creation and proxy activation are not automated by this package. If using Docker, proxy its mapped host port rather than the internal container bind.

## Docker alternative
The image uses `node:22-alpine` in both stages and installs the locked production tree with `npm ci --omit=dev`; no Bun image or executable is used.
```sh
GATEWAY_ENV_FILE=/private/gateway.env docker compose config --quiet
GATEWAY_ENV_FILE=/private/gateway.env docker compose up --build -d
curl --fail http://127.0.0.1:3002/health
curl --fail http://127.0.0.1:3002/ready
```
Compose fixes the internal port at 3002 and binds the external port to loopback. To avoid a conflict set `GATEWAY_BIND_PORT=4082`; generate Nginx for that external port. Use Docker secrets or a protected local env file, not plaintext committed credentials. Dockerfile healthcheck proves liveness only, not readiness or chat acceptance.

## Shared hosting
Ordinary PHP/shared hosting without a persistent Node process and WebSocket reverse proxy cannot run this gateway. Host the web app separately and run the gateway on a VPS/container host with its own WSS domain. Do not claim one-click installation from the Admin panel on unsupported hosting. This panel prepares files and verifies connections; it cannot SSH/provision arbitrary servers from the web worker.

## Acceptance before activation
Verify two accounts and a forbidden third account: room/DM permissions, blocks, multiple tabs, delivery/read states, disconnect/replay, and gateway outage with SAME client message ID fallback. A health response does not grant acceptance. Keep production activation OFF until separately approved hosted tests pass.
