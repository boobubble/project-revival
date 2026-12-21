# Portable WebSocket npm installer compatibility report

Date: 2026-12-21 UTC
Verdict: **SOURCE COMPATIBLE WITH STANDARD NODE.JS 22 + NPM. NO BUN PREREQUISITE.**

## Implemented compatibility changes

- Added a committed npm `package-lock.json` (lockfileVersion 3) with registry-resolved versions and integrity hashes.
- Declared `node >=22` in `package.json`; runtime and test commands remain Node commands.
- Linux installer now requires `npm`, copies `package-lock.json`, and runs exactly `npm ci --omit=dev`.
- Docker dependency and runtime stages now use `node:22-alpine`; the dependency stage runs `npm ci --omit=dev` from the npm lockfile.
- Release payload uses `package-lock.json`, not `bun.lock`. Bun is not needed for installation, testing, startup, upgrade or rollback.
- The community systemd unit remains unchanged and still executes `/usr/bin/node /opt/community-chat/current/server-secure.js`.
- Installation, upgrade, troubleshooting and deployment documentation now use npm commands and identify liveness/readiness limits.

## Locked production dependencies

| Dependency | Declared range | Locked version |
|---|---|---|
| `@supabase/supabase-js` | `^2.120.1` | `2.120.1` |
| `jose` | `^6.1.0` | `6.3.1` |
| `ws` | `^8.18.3` | `8.23.4` |

The lockfile also fixes Supabase auth/functions/postgrest/realtime/storage packages at `2.120.1`, `@supabase/phoenix` `0.4.5`, `iceberg-js` `0.8.1`, and `tslib` `2.8.1`. Optional native peers remain optional. PGlite `0.6.3` is development-only and is absent from the production installation.

## Verification executed

| Check | Result | Evidence boundary |
|---|---|---|
| Clean development install without Bun | **PASS** | Node `v22.24.0`, npm `10.9.9`; clean PATH contained Node/npm/npx/sh only and `command -v bun` failed. `npm ci` installed 12 packages from the lockfile. |
| Existing gateway scenarios | **29 passed, 0 failed, 0 skipped** | Ran `npm test` in that clean Bun-free Node 22 install. Includes real loopback sockets, signed JWTs, authorization/privacy, receipts/presence, recovery, diagnostics and disposable PostgreSQL tests. Supabase services are fixtures, not LIVE. |
| SQL revision 2 scenarios | **34 passed, 0 failed, 0 skipped** | Later run of `npm test` after the hardened SQL, rollback script and 5 new database scenarios (privilege matrix, privilege boundary, activation OFF, readiness guard, rollback). Node `v24.24.0`, npm `11.21.3`; the Node 22 clean-install run above was not repeated. Disposable embedded PostgreSQL only. |
| Clean production install without Bun | **PASS** | Separate empty dependency directory; `npm ci --omit=dev` installed 11 packages. Supabase/jose/ws present; PGlite absent. |
| Real package startup | **PASS** | Ran actual `npm start` from the production-only install under Node 22 without Bun. A local HTTPS fixture supplied only the dependency RPC response; no LIVE service was contacted. |
| Liveness and readiness | **PASS** | Actual `/health` returned 200; actual `/ready` returned 200 with protocol 3, `acceptanceVerified:false`, and `guestsEnabled:false`. Readiness success here verifies the fixture contract, not hosted acceptance. |
| Installer upgrade path | **PASS** | Isolated temporary-root harness performed real `npm ci --omit=dev` installs for release-1 and release-2, then advanced the current release pointer. No real host service/path was used. |
| Failed-upgrade recovery | **PASS** | A forced `/ready` failure for release-3 automatically restored release-2. |
| Manual rollback and uninstall | **PASS** | Manual rollback restored release-1; uninstall removed only the temporary community-chat unit. The harness used fake systemctl/curl/useradd commands and temporary `/opt`/`/etc` roots. It is script-logic verification, not a real systemd service test. |
| Shell and supervisor validation | **PASS** | `bash -n` accepted install/rollback/uninstall scripts. `systemd-analyze verify` accepted the unit; unrelated sandbox target permission warnings remained. |
| Packaging contract test | **PASS** | The existing installer configuration scenario now also checks Node >=22, npm lock integrity entries, exact production install command, Node 22 Docker base, unchanged Node service executable and rollback service scoping. All 29 scenarios still pass. |

## Not externally verified

- Docker CLI/daemon is unavailable, so an actual image build/container start was not performed. The Dockerfile and Compose contract were source-checked only.
- No authorized disposable Linux systemd host, real Nginx/TLS configuration or hosted A/B/C account sessions were available. Real service installation/restart, proxy acceptance and production load remain external checks.
- The local startup used a fixture HTTPS Supabase dependency. Actual installation-specific Supabase Auth/PostgREST/RLS acceptance remains separate.

## Production safety

No LIVE Supabase schema/data/RLS/secrets/Storage were read or changed for this compatibility work. No LIVE VPS files, Nginx, ports or existing services were changed or restarted. No production activation or publishing change occurred. The multiplayer service and public port 3001 consumers remain untouched.
