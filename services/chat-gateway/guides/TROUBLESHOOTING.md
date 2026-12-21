# Troubleshooting

- Configuration rejected: use literal `KEY=value`, no quoting/interpolation/duplicates. Set all private keys only on the gateway host; URL must be an HTTPS origin and allowed origins must match the app exactly.
- Health 200 / ready 503: inspect installation-specific RPC/table grants and the prepared receipt/presence dependencies on an isolated target. Do not run pending SQL on Yaarzo LIVE.
- WSS fails: check DNS/TLS, Nginx upgrade headers, CHAT_PATH, exact browser origin and loopback port. A health URL and socket must use the same approved host.
- Admin host not approved: add the intended hostname to hosting `YAARZO_INTEGRATION_ALLOWED_HOSTS`, or use the explicit independent build gateway setting. Do not widen to arbitrary hosts.
- Diagnostic unsupported: upgrade gateway source to protocol 3 read-only diagnostic support. Do not accept a legacy `authenticated` reply as diagnostic success.
- Authentication rejected: verify this installation's Supabase URL, user access token expiration, JWKS signing algorithm or explicit legacy auth-server mode; revoked/anonymous users are rejected. Never log the token.
- Delivery/presence unavailable: canonical history and same-ID Supabase fallback remain the recovery path; verify the additive schema and authenticated grants.
- Flood limit reached: existing guards are process-local and count ALL frames; reconcile shared proxy peer addresses and normal traffic before accepting production load.
- Installer fails: it requires Linux root, `/usr/bin/node` 22+, npm, curl/systemd and the NEW dedicated service names; Bun is not required. Keep `package-lock.json` unchanged and use `npm ci --omit=dev` rather than an unconstrained dependency update. Automatic rollback restores the prior process, not SQL or manually edited proxy configuration.
- Shared hosting: use a separate persistent Node VPS/container gateway, not the app's stateless web host.
