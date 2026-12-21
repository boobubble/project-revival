# Database installation architecture

## Real boundaries

The TanStack web app runs on managed, stateless hosting. Database DDL uses the Supabase Management API over HTTPS, not a service-role REST request, subprocess, or privileged public SQL endpoint. This capability requires a private scoped customer-project Management token with database read/write permission. The API is beta; its hosted behavior has not been exercised in this request.

Before any target request, the app requires explicit independent mode, the hosting-bound project reference and a URL matching it. The LIVE reference is always denied. Browser requests carry an authenticated Supabase session; the server revalidates the user with Auth and requires a confirmed non-anonymous account matching the private hosting owner ID. The customer cannot submit a project ref, SQL, user ID or token to a migration handler.

```text
Customer wizard
  -> authenticated server function
  -> confirmed, hosting-bound installation owner
  -> independent project guard
  -> complete package/checksum/dependency validation
  -> private customer Management API transport
  -> PostgreSQL transaction + advisory lock + private ledger
  -> explicit schema verification
```

## Package and engine

Four draft SQL migrations reconstruct verified structural/behavior metadata, constraints/security, then isolate configuration binding for the customer. The package manifest deliberately remains `ready=false`: missing/redacted function bodies and unavailable source RPCs are unresolved, and a fresh Supabase security/platform test has not run. Nothing can execute by simply clicking Install while these blockers remain.

Engine planning rejects changed checksums, unknown or duplicate versions, dependency gaps, locked state and untracked existing tables. The PostgreSQL wrapper repeats history/dependency checks under an advisory transaction lock. It executes each immutable migration in a subtransaction; an exception rolls back its DDL and records only SQLSTATE. An interrupted request that aborts its transaction may leave no new row, making the same immutable version safe to retry. Never edit an applied checksum or use DROP/reset to adopt a database.

The private `yaarzo_installation` schema contains migration history and one-time bootstrap state. Public/anon/authenticated have no access. Ledger rows record version/checksum/status/start/completion/attempt/error-code metadata, never raw SQL error text, credentials or passwords.

## Verification limits

The verifier compares table columns/defaults/nullability, constraints, indexes, RLS flags, policy expressions/roles, function identities and trigger presence. It does not prove function runtime behavior, function body integrity, inherited grant safety or cross-session concurrency. Those remain explicit prerequisites for final certification; the package cannot yet become ready.

No parallel configuration system is created: the existing /install and /admin/integrations wizard renders customer engine/owner account controls and reuses runtime settings, encryption, audit and locking. LIVE /install still redirects to protected settings.

## Hosting

Independent hosting must supply matching public build and private Supabase connection values from the existing installation instructions, plus:

- YAARZO_INSTALLATION_PROJECT_REF: exact independent customer project.
- YAARZO_INSTALLATION_MANAGEMENT_TOKEN: private scoped Management API permission for that project only.
- YAARZO_INSTALL_OWNER_USER_ID: confirmed intended owner's immutable Auth user ID, set by the trusted hosting operator, never derived from user-editable metadata.
- APP_CONFIG_ENCRYPTION_KEY: existing protected 64-hex key; not stored in the application database or printed.

Persistent Node/VPS/Docker operators can use the existing private key helper with a protected volume. Managed/serverless hosts require private secret configuration. Keys are never overwritten automatically; rotation is not implemented.
