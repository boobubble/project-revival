# Migration reference

Four immutable draft files are generated from verified read-only LIVE metadata. They are not applied to LIVE. The package is intentionally blocked and is not a complete installable release.

| Version | Migration | Dependencies | SHA-256 |
|---|---|---|---|
| 1 | 0001_tables.sql | None | `7734530bca759cee42ffb2bbc5c33aab24c9a163724a4a6e60db2476cca76a9c` |
| 2 | 0002_functions.sql | 0001_tables | `8209b91b940982fc1fdd6b44fa4f5383137009631f43f8d13505f0bb64c87fb9` |
| 3 | 0003_constraints_security.sql | 0002_functions | `557d2b0052107192b1d46e2ce05345df5f2c2774bf13c1be2b26bd50bfa8e5da` |
| 4 | 0004_customer_binding.sql | 0003_constraints_security | `dc87e1545acb5297789df52956dc7c86643b7f2c2fa8f2ca0cf81b78fd7fd117` |

## Coverage

- 0001: 54 tables, 369 columns, 10 enums, 1 sequence, primary/unique constraints, explicit verified table grants and RLS.
- 0002: 118 available public/private functions and explicit verified execution grants. Two redacted function bodies are omitted, not guessed.
- 0003: remaining foreign/check constraints, non-constraint indexes, 39 triggers, 47 public policies, 2 storage policies and default-only customer singleton settings (no copied LIVE records).
- 0004: intentional customer configuration binding adaptation; preserves binding during subsequent installer progress/reconfiguration. Never apply it to LIVE.
- The private engine ledger/bootstrap tables are created by the engine control SQL, separate from these 54 application tables.
- Bucket definition and two realtime policies remain platform requirements, not silently applied or certified.

## Recovery

Never replace applied SQL/checksums. Failed immutable versions can be retried after resolving external dependencies; their partial transaction is rolled back. A crashed outer request may leave no durable running row, in which case retry uses the same immutable version. Unknown versions, checksum drift, missing dependencies, incompatible untracked tables and locked installers stop execution. No destructive reset/adoption exists.

## Blocking dependencies

- public.social_execute: tool-redacted definition; full safe verified definition required
- public.social_flag: tool-redacted definition; full safe verified definition required
- public.yaarzo_admin_catalog: static source RPC absent from LIVE
- public.yaarzo_save_admin_catalog: static source RPC absent from LIVE
- public.yaarzo_set_global_role: static source RPC absent from LIVE
- Two realtime.messages policies require authorized platform configuration; no postgres_changes publication tables were found
- Fresh Supabase execution/registration/core functionality and inherited storage policy security audit not verified
