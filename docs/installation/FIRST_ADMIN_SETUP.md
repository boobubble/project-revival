# First administrator setup

## Actual available behavior

An independent configured deployment displays name, email, password and confirmation fields. These use normal Supabase Auth signup. Passwords must match and contain at least 12 characters; they are cleared after submission and are not sent to the app's migration functions. Signup is NOT administrator bootstrap.

When Auth requires confirmation, the screen asks the owner to confirm the email and sign in. It does not auto-confirm accounts, write auth.users, assign roles from metadata, or declare setup complete.

The trusted deployment operator must authorize that confirmed account's immutable ID in private hosting settings. A signed-in ordinary account, guest/anonymous session, unconfirmed owner, wrong identity or production-mode account cannot invoke privileged installation.

After the full package becomes verified and applied, the protected bootstrap handler is designed to:

1. Acquire the same advisory transaction lock used by migration execution.
2. Reject locked installation, another completed bootstrap, or any pre-existing admin/allowlist before first bootstrap (no takeover).
3. Verify the confirmed Auth account and profile lifecycle.
4. Insert the application admin role and configuration-admin allowlist in the same transaction.
5. Verify system_is_config_admin with the authenticated subject claims.
6. Record bootstrap completion and changed-name-only configuration audit.

Retries for the same owner are idempotent; other owners cannot repeat bootstrap. Cross-session concurrency and actual hosted Auth/role assignment remain unverified. The handler currently blocks before role writes because the package is incomplete; secure access unit tests passing is not proof that first-admin provisioning works end to end.

## Recovery

Confirm the original account rather than creating a replacement identity. Preserve its hosting owner binding. If a bootstrap transaction fails, its roles/allowlist/audit changes roll back together. Existing independent admins must use regular protected reconfiguration, not first-admin takeover. Existing LIVE admins and roles were not changed.
