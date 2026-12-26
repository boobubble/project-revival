---
name: yaarzo-code-review
description: Review Yaarzo code changes for correctness, security, maintainability, performance and compatibility with its actual stack.
---

# Yaarzo Code Review Skill

## Architecture assumptions to verify
Yaarzo's current application context includes TanStack Start, React 19, Vite and Supabase. Chatrooms use Yaarzo's native Supabase-backed realtime chat architecture with a WebSocket service; Grupo PHP is not part of the current chat architecture. Verify current repository and deployment state before relying on these assumptions.

## Review workflow
1. Identify the exact branch, commit, diff, affected routes, services, migrations and tests.
2. Read surrounding code and existing conventions before judging a change.
3. Trace the full path: UI → client state → API/server function/WebSocket → authorization → database → response/error handling.
4. Check correctness, edge cases, race conditions, retries, idempotency and backwards compatibility.
5. Check authentication and authorization separately. A hidden UI control is not access control.
6. For Supabase, inspect RLS policies, grants, ownership checks, service-role usage and migration safety.
7. For WebSockets, inspect handshake authentication, token expiry, room membership authorization, event validation, reconnect behavior, duplicate delivery, rate limits and cleanup.
8. Check React lifecycle, subscriptions, stale closures, cleanup, loading/error/empty states and accessibility.
9. Check performance, N+1 queries, unnecessary rerenders, unbounded subscriptions and resource leaks.
10. Run relevant tests and build/lint checks if authorized and available. Report exactly what ran and what did not.

## Finding format
For every finding include:
- Severity: Critical / High / Medium / Low
- Exact file and line or symbol
- Reproduction path or triggering condition
- Why it is a defect or risk
- User/business impact
- Recommended fix
- Test that proves the fix

## Review principles
- Report actionable defects, not style preferences.
- Do not claim a bug without evidence.
- Do not silently rewrite code during a review-only task.
- Distinguish confirmed findings from hypotheses.
- Check whether tests actually exercise the reported behavior.
- Do not assume a successful build proves runtime correctness.

## Yaarzo-specific review areas
Authentication, profiles, chatrooms, DMs, friends, online presence, notifications, posts, communities, mini-games, moderation, admin permissions, SEO routes and analytics instrumentation.

## Guardrails
No production database changes, SQL migrations, secrets, billing/payment changes, production backup hosting changes or deployment changes without separate explicit approval. Keep previously excluded radio playback controls, production backup hosting and payment/billing features out of scope unless reauthorized.
