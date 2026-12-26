---
name: yaarzo-qa-testing
description: Build and execute risk-based functional, integration, regression and end-to-end testing for Yaarzo.
---

# Yaarzo QA & Testing Skill

## Mission
Prove that user-facing workflows work end-to-end, including failure paths, permissions and realtime behavior.

## Workflow
1. Read the feature requirement and identify expected user outcomes.
2. Map actors, roles, states, dependencies and acceptance criteria.
3. Inspect existing test framework and test conventions before adding tests.
4. Build a risk-based test matrix: happy path, negative path, boundary, permissions, concurrency, recovery and regression.
5. Test UI, API/server functions, database policies and WebSocket events at the appropriate layers.
6. Use deterministic fixtures and isolated test data. Avoid production user data.
7. Run focused tests first, then relevant regression suite, lint and build.
8. Record command, environment, result, failures and limitations.
9. Fix only within authorized scope; add regression coverage for every confirmed defect.
10. Re-run tests and provide evidence.

## Yaarzo critical journeys
- Signup, login, logout, session expiry and account recovery.
- Profile creation and privacy settings.
- Join/leave public and private chatrooms.
- Send, receive, persist and reload messages.
- DM authorization and message ownership.
- WebSocket disconnect, reconnect, duplicate events and multi-device sessions.
- Online presence and offline cleanup.
- Friend requests, accept/reject/remove/block.
- Notifications: create, deliver, read and mark unread.
- Posts, comments, reactions and visibility.
- Community membership and permissions.
- Reporting, moderation actions and audit trails.
- Admin role boundaries.
- SEO route rendering, metadata, canonical and sitemap behavior.

## Test case format
ID | Priority | Preconditions | Steps | Expected result | Actual result | Evidence | Status.

## Realtime test dimensions
- Two or more users in the same room.
- Users in different rooms must not receive each other's private events.
- Refresh during an active session.
- Network loss and reconnect.
- Token expiry during a connection.
- Simultaneous sends and ordering.
- Duplicate event delivery and idempotency.
- Multiple tabs/devices.
- High message volume and connection cleanup.

## Quality gates
- No unresolved Critical/High defects for release-critical paths.
- Authorization tests cover positive and negative cases.
- Tests are repeatable and do not depend on real users.
- No secrets or private user data in test output.
- Build success is not treated as proof of feature correctness.

## Guardrails
Do not run destructive tests against production. Do not change production data, migrations, secrets or deployment configuration without explicit authorization. Report skipped tests rather than implying they passed.
