# Authentication and security

Production verifier uses Supabase JWKS at `/auth/v1/.well-known/jwks.json`, ES256/RS256 only, exact issuer `/auth/v1`, audience `authenticated`, required sub/exp/iat/role, UUID identity, authenticated role and no anonymous user. Online `getUser(token)` must agree with the signed subject. No legacy HS256 secret is guessed or embedded. Unavailable JWKS/Auth rejects access. The five-second handshake timeout, expiry timer and 30-second heartbeat account revalidation prevent indefinitely authenticated stale sockets. Revocation visibility follows Supabase's actual `getUser` behavior and is not claimed to invalidate every still-unexpired signed token instantly.

Service-role credentials are only in the external Node environment. Existing privileged RPCs authorize every write; target fanout repeats read authorization and blocking checks. Origin/path restrictions, 16 KiB payload cap, one MiB socket backpressure guard, stale-session cleanup and serial per-socket commands remain enforced. Logs contain startup/service metadata, not JWTs or message contents.

Existing gateway IP/event counters were preserved (five connections per IP; 30 frames per ten seconds); no new ad-hoc rate-limiting system was introduced. These are single-process counters, not distributed abuse controls. A supported upstream/infrastructure policy and load test are required before broad production rollout. NAT users share IP capacity.

Guest HMAC tickets remain available in the pre-existing module but gateway guest authentication defaults off and the application's new chat transport is registered-user only. Do not set `CHAT_GUESTS_VERIFIED=true` without separate live guest acceptance; guest Supabase behavior was not expanded.

Tests cover real signed JWT verification, invalid/expired/missing-exp/role/audience/issuer/tampered/revoked failures; real local socket room/DM isolation, blocked delivery, failed persistence, duplicate hints, multi-session presence and authorized read pointers. Persistence and account responses in those local tests are fixtures, not LIVE Supabase acceptance.
