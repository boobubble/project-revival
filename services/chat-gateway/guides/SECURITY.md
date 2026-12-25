# Security configuration

Exact HTTPS allowed origins, no wildcard. Bind behind a trusted TLS proxy; only loopback peers may provide X-Real-IP. Do not forward an untrusted X-Real-IP through an external load balancer. Docker uses its bridge peer by default, so per-IP limits apply to that proxy peer; reconcile trusted proxy topology before load acceptance, never blindly trust forwarded headers.

`CHAT_AUTH_MODE=jwks` verifies ES256/RS256 via installation JWKS plus Supabase online getUser. For legacy symmetric signing, explicitly use `auth-server`: Supabase Auth verifies the token online; the gateway still enforces issuer, audience, expiration, issued-at, role, non-anonymous user and matching identity. No JWT signing secret is distributed. Provider outages fail closed.

Service-role key is gateway-host-only. Authorization RPCs and authenticated device RPCs are authoritative; client actor IDs cannot elevate access. Read-only Admin diagnostics never create leases or perform chat writes. Guest gateway defaults OFF. Explicit opt-in requires a shared private HMAC ticket secret, a fresh app-signed ticket, durable single-use nonce consumption, current guest session validation on every command/heartbeat/fanout and per-tab private receipt/lease RPCs. It never trusts a client-supplied guest ID. No production activation occurred.

Structured logs contain event names/service only, no raw frames, credentials, tokens, identities or provider errors. `/health` and `/ready` expose only status/protocol/public capability flags. `/ready` checks dependencies; it never claims hosted acceptance.

Preserved existing process-local defenses: 5 simultaneous sockets per observed peer IP, 16 KiB frames, 30 inbound frames per 10 seconds, authentication deadline, ping/pong cleanup and bounded deduplication. These are single-instance guards, NOT a distributed rate limiter. No new backend limiter or cross-instance quota was added; the hosted backend has no standard primitive for it. Do not treat a gateway instance as a global limit. Load acceptance and any proxy-level policy remain external requirements.

Single-instance deployment only. Durable receipts/presence survive process replacement through Supabase; cross-replica event fanout is not implemented. Browser receipt acknowledgment is not a human-read receipt; read has its own authorized monotonic cursor.
