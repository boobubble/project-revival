# Upgrade

1. Back up the prior release path, private environment and reverse-proxy configuration on the authorized host; never include secrets in the distributable.
2. Review protocol/SQL dependencies. Apply no automatic SQL; new schema needs separate authorization and isolated acceptance.
3. In a disposable checkout with Node 22+ and npm (without Bun), run `npm ci` and `npm test`. The installer later runs `npm ci --omit=dev` from the committed `package-lock.json`. Reconcile Node/npm and existing ports. Independent installations must use their own Supabase and allowed app origins.
4. Install a NEW release ID with `scripts/install.sh --apply`. It records the previous release, installs with `npm ci --omit=dev`, and automatically restores the prior release if liveness/readiness fails. It refuses silently changed private credentials. The systemd unit continues to execute `/usr/bin/node`.
5. Validate TLS/proxy and Admin read-only diagnostic; test account isolation, same-ID fallback and receipt/presence recovery. Do not activate solely because startup succeeded.
6. Docker: pin the prior image digest, build the new image, use the same protected environment, then verify `/ready` and actual hosted protocol. Restore the previous image if acceptance fails.

Existing Yaarzo uses an older secure-test path. The gateway retains that alias while the configured CHAT_PATH supports `/chat` or a buyer-specific path. No legacy public gateway consumer or multiplayer process should be replaced.
