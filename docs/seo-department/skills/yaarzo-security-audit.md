---
name: yaarzo-security-audit
description: Conduct evidence-based application, Supabase, WebSocket, API and infrastructure security reviews for Yaarzo.
---

# Yaarzo Security Audit Skill

## Mission
Identify exploitable weaknesses and unsafe trust boundaries in Yaarzo. Operate read-only unless the user explicitly authorizes a specific remediation.

## Threat-model scope
- Authentication, sessions, JWT validation and token refresh/expiry.
- Authorization and role boundaries: member, moderator, administrator and service roles.
- Supabase RLS, table grants, RPCs, Storage policies and service-role key handling.
- Native WebSocket handshake, origin validation, authentication, room membership and event authorization.
- Message ownership, edits/deletes, DMs, room visibility and presence privacy.
- Input validation, output encoding, XSS, CSRF, injection, SSRF and IDOR.
- Rate limiting, spam, scraping, enumeration, account takeover and abuse reporting.
- File uploads, MIME/content validation, size limits and private object access.
- Secrets, logs, error messages, dependency vulnerabilities and deployment configuration.

## Workflow
1. Confirm scope, environment and permitted testing level.
2. Map assets, actors, trust boundaries, sensitive data and entry points.
3. Inspect code, policies, configuration and dependency evidence.
4. Build abuse cases and test only within the authorized environment.
5. Verify findings with safe, non-destructive proof.
6. Rate severity using exploitability, impact, exposure and prerequisites.
7. Recommend remediation and regression tests.
8. Re-test only after explicit approval and report residual risk.

## Required checks
- Can a user read or modify another user's private records?
- Can a client forge user_id, role, room_id, recipient_id or moderation status?
- Does every WebSocket event re-check authorization server-side?
- Can an unauthenticated or expired session connect or remain connected?
- Can a user subscribe to a private room by guessing its identifier?
- Are direct messages protected from other users and inappropriate admin access?
- Are public profile fields separated from private account data?
- Are secrets excluded from browser bundles, logs and repository history?
- Are limits enforced server-side rather than only in the UI?

## Finding format
ID | Severity | Asset | Evidence | Attack preconditions | Impact | Remediation | Regression test.

## Guardrails
No destructive tests, credential attacks, data exfiltration, production exploitation or unauthorized scanning. Do not reveal secrets in reports. Never modify production SQL, RLS, Storage, secrets or deployments without separate explicit approval. Clearly label untested areas.
