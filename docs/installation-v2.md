# Yaarzo Easy Installation Wizard 2.0 — actual implementation

## Available

- `/install` is the dedicated first-run route. Existing LIVE deployments redirect to `/admin/integrations`; uninstalled independent public pages redirect to `/install`.
- The installation tab at `/admin/integrations` renders the same seven-step wizard and shares configuration, encrypted secret handling, audit and optimistic-version progress storage.
- Private inspection and progress functions enforce Supabase authentication and configuration administrator authorization before reading or writing privileged settings. Public first-run status returns only mode and readiness booleans.
- Progress advances only after required checks pass. Existing legacy progress labels are not treated as proof of completed checks. Locked installations require secure administrator reconfiguration.
- Exact application-client Vite alias supplies an app-owned adapter without modifying generated clients. Production stays on the original project. Independent builds must match their hosting connection and cannot use the LIVE project or fall back to it.
- Full application table and callable-function inventory replaces configuration-only assumptions in installer inspection. Inventory is not a complete executable baseline and does not certify column definitions, function bodies, grants, storage rules or realtime configuration.
- Persistent Node/VPS/Docker operators can run `node scripts/provision-installation-key.mjs /absolute/private/config /absolute/public/webroot`. It creates 32 cryptographically random bytes as 64 hexadecimal characters, preserves existing keys, checks 0700 directory/0600 file permissions and rejects symlinks/public-root storage. It never prints the key. The host must load the private file into APP_CONFIG_ENCRYPTION_KEY securely; the managed app does not read arbitrary durable files.

## Independent hosting configuration

An independent deployment requires matching build and private hosting configuration:

- Build: VITE_YAARZO_INSTALLATION_MODE=independent, VITE_YAARZO_CUSTOMER_SUPABASE_URL, VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY.
- Server: YAARZO_INSTALLATION_MODE=independent, YAARZO_CUSTOMER_SUPABASE_URL, YAARZO_CUSTOMER_PUBLISHABLE_KEY, YAARZO_CUSTOMER_SERVICE_ROLE_KEY.
- Private encryption: APP_CONFIG_ENCRYPTION_KEY, exactly 64 hexadecimal characters, outside the database.

The server requires an independent build and matching public connection. Changing build values requires a rebuild. Hosting credentials cannot be mutated reliably by a managed web request. A missing customer connection shows a simple hosting instruction without touching LIVE.

## Not complete — explicit blockers

- No complete versioned executable Yaarzo schema baseline is present in the source. The live application inventory has 54 tables, while the archive contains only the configuration migrations added previously. No partial/invented migration or reset is offered.
- No target database migration executor, migration ledger, conflict detector or interrupted-migration recovery has been certified. Schema definitions, grants, functions, triggers, indexes, Auth lifecycle handling, required storage/realtime policies and versioned safe migration execution still need to be assembled and tested against an authorized isolated customer project.
- Fresh initial-administrator creation has not been implemented. A trusted deployment operator must provision the first account, application role and configuration-admin allowlist before protected setup. No guest bootstrap-admin endpoint exists.
- Managed/serverless hosting requires manual private hosting-secret setup. Automatic durable filesystem key provisioning is not claimed there.
- Key rotation is not implemented. Existing keys must never be overwritten; rotation needs transactional re-encryption with old/new keys retained until verification.
- Final completion is blocked by failed/unverified checks, including enabled external chat or multiplayer authenticated sessions. Disabled optional integrations remain disabled.
- Existing production was not migrated or republished during this request.

## Verification

- Browser: existing LIVE `/install` redirects to protected settings; guests see the existing sign-in gate; account sign-in and homepage work.
- Browser on isolated source copy: unconfigured independent deployment redirects to wizard, reports hosting requirements, opens technical details and has no mobile horizontal overflow or runtime errors. This is a hosting-state smoke check, NOT a fresh database installation test.
- Tests cover mode isolation, production protection, missing configuration, routing, legacy/validated progress, required checks and secure persistent-host key generation/persistence across another Node process.
- 458 tests across 76 files passed; production build passed; changed-feature lint and TypeScript check passed.
- No isolated fresh Supabase project, initial administrator, migration execution or authenticated live save was exercised.

The requested one-click fresh-customer installation completion criteria have not been met.
