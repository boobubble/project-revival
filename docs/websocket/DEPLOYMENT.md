# External Node gateway deployment

> Yaarzo VPS: the executable, ordered instructions are in `vps/YAARZO_VPS_DEPLOYMENT_RUNBOOK.md` (dedicated loopback port 3012, `/opt/yaarzo-chat`, `yaarzo-chat.service`). Where this overview mentions port 3002 for Yaarzo, the runbook takes precedence. Still prepared only; nothing deployed.

## Actual status
No VPS connection is available in this workspace. Actual Nginx configuration, process supervision, port 3001/3002 state and hosting environment could not be inspected. `services/multiplayer/` and a committed Nginx configuration are not present in this workspace; the existing multiplayer client remains unchanged. No VPS file was overwritten or service restarted. Public `https://ws.yaarzo.com/health` returned HTTP 200 with service `yaarzo-ws`; this does not identify this newly changed service or prove chat authentication. No production gateway or web app was published during this task.

## Prepared, not installed
`services/chat-gateway/deploy/nginx-chat.conf` is an additive TLS-server snippet; it preserves existing root/port 3001 and multiplayer routes. `yaarzo-chat.service` is a Linux systemd template. Check actual Node executable, service user, directory and proxy config before using. Do not replace the whole Nginx configuration.

1. On the authorized VPS, inspect existing processes, Nginx TLS server and all public/multiplayer upstreams. Keep existing `/secure-test` routing and public consumers intact.
2. Place only the chat service source, `package.json` and `package-lock.json` in `/opt/yaarzo-chat`; with Node 22+ and npm, install production dependencies with `npm ci --omit=dev`. Bun is not required. Create a dedicated unprivileged service user.
3. Store a private, owner-readable environment file at `/etc/yaarzo-chat.env`: `HOST=127.0.0.1`, `PORT=3002`, `CHAT_PATH=/chat`, original LIVE `SUPABASE_URL`, server-only `SUPABASE_SERVICE_ROLE_KEY`, public `SUPABASE_PUBLISHABLE_KEY`, and exact approved `CHAT_ALLOWED_ORIGINS`. Keep guest verification flag absent. Never copy environment files into the repository.
4. Install/check the service template against the real VPS. If port 3002 is already occupied by the secure-test service, use a separate free loopback port and matching additive upstream or perform an authorized controlled upgrade, not blind replacement.
5. Merge the proxy snippet into the existing TLS host. Run `nginx -t` before reload; inspect upgrade headers, certificate, origin handling, readiness and graceful restart.
6. Test at least accounts A/B plus C isolation with real room/DM persistence, blocking, typing, reads, multiple tabs, network interruption and fallback. Repeat multiplayer gameplay separately.
7. Keep existing mode enabled throughout. Testing can use a dedicated `/chat` client with the same existing persistence RPCs. Do not dual-send different message IDs. Admin endpoint saving cannot turn on delivery: it rejects chatEnabled until verification. The build-time flag must also remain off until acceptance.
8. Only after acceptance, authorize a release enabling the verified endpoint/transport. Re-publish web client changes separately from the Node service. `/ready` reports dependency reachability and protocol version, always `acceptanceVerified:false`; it is not an activation credential.

External requirements: authorized VPS access, real existing Nginx/service configuration, approved exact origins, gateway server secrets for the original project, and authorized distinct test-account sessions. No credentials should be pasted into chat. Web publishing cannot deploy this Node gateway into the Cloudflare worker.
