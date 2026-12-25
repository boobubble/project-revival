# Source-to-VPS deployment manifest

Date: 2026-12-25 UTC. Regenerated from the exact current npm package `portable-chat-gateway.zip`. **Prepared manifest only; not deployed.**
Current verdict: **SOURCE READY FOR CONTROLLED VPS TESTING**, single instance and only after the isolated additive-SQL prerequisite. Not production acceptance. Hosted acceptance: **BLOCKED BY EXTERNAL REQUIREMENT**.

## Release identity

- Package: `portable-chat-gateway.zip` (served by the app at `/downloads/portable-chat-gateway.zip`).
- Package SHA-256: `baee42c9caf81bc0151eb055a7595df6f70f340fa44d89775b2c44bc869923bf`.
- The package's own `SHA256SUMS` lists 38 entries. On regeneration every entry was checked three ways: archived bytes, the `SHA256SUMS` line, and the same file in the source tree. All 38 agree.
- The source is identified by these content hashes. The earlier baseline revision `6d2b1e5095780b06ae4febcd737b092843478b37` belongs to `VPS_SOURCE_RECONCILIATION.md` (historical part) and does not identify this package.

## Exact package file set (SHA-256 over the archived file bytes)

Paths are relative to `services/chat-gateway/` inside the package. Future Yaarzo runtime destination: `/opt/yaarzo-chat/`, separate from the existing `/opt/yaarzo-ws/`, which stays untouched. The portable installer instead uses `/opt/community-chat/` with `community-chat.service`. Do not mix the two roots/units. Preserve subdirectories.

| Relative file | Requirement | SHA-256 |
|---|---|---|
| `server-secure.js` | Runtime entrypoint | `826e0a6fd60f2770434382596675d99022a831df0f5c33683304b926eedd550d` |
| `configuration.js` | Runtime environment-only configuration | `7ddbee016841558ebad2597f993a93d879c33b88593c09a2fd525bcd71811fdd` |
| `authentication.js` | Runtime JWT/account verifier (`jwks` or `auth-server` mode) | `5af0bbe71fd5e6ff4e96f16ec8e7b554710d7bed7c1b179ec498783e8209a577` |
| `protocol.js` | Runtime authorization/persistence adapter | `0b6bf550988291afbf7eb6aeed759c8188e92f020485a96ad08d1057d7b4c0af` |
| `delivery.js` | Runtime durable receipt/lease adapter | `a51de9de34fd904b510132f2956de2be17d5c2c6d7a64c459dfe329021d4e74b` |
| `package.json` | Node >=22 dependency declarations, `npm start` / `npm test` | `1401938f5e6df19bafdf555ce14a48ffa6e089e87414760904ada1f0de5af654` |
| `package-lock.json` | Reproducible npm resolution and integrity (lockfileVersion 3) | `9ad53c72f45484ee83c3a4593455e4f5e22ba2c0191b50e73dfacb2dadf781cd` |
| `protocol.d.ts` | Types/reference; not imported at runtime | `daac3e125eae9729df56cd4394afb1fbe6d0b7df7b393c4d3118eb0c2432f43f` |
| `.env.example` | Secret-free environment template | `7b6e9c75c0098f1553a1bd6d8a3895538f05398b47bef75303a5bd478a46c123` |
| `.dockerignore` | Docker build exclusions | `111dace7b6a2645a6caa0e256aff5d760e4cbe399a4ec875242c20df3626f053` |
| `Dockerfile` | Prepared `node:22-alpine` image using `npm ci --omit=dev`; not startup-tested | `295c6d454023a2c7922682465f8652789bc259faec78f9abc174eea3810501d4` |
| `compose.yaml` | Prepared restricted Compose file; not startup-tested | `0378f6150c8b94501f6724dc0856f50335b2cbfd53a80bd5611fa1af1ec1cf37` |
| `deploy/nginx-chat.conf` | Additive proxy template; not installed | `e3540ed7c0bf983c97fbac731e732bcb6295e78120f3fdbb2aef54cac99ad4b9` |
| `deploy/yaarzo-chat.service` | Yaarzo-specific supervisor template; not installed | `5b8b05d913a623da1b6039a08f85709080e40b89d9b3a0eb36655f298c1e5a11` |
| `deploy/community-chat.service` | Portable supervisor template; not installed | `9ae43d358083950553f579ac6ef78fa3e254f9a766bf49a7e5725886413e5016` |
| `scripts/configure.mjs` | Configuration/Nginx snippet generator | `a4aa78936d1a56176d96dfd7a91aa5700460ac971f9201722943a454515a7754` |
| `scripts/install.sh` | Opt-in Linux installer (`npm ci --omit=dev`); not run on any host | `688f3a114d859303bccf455bcdde1970af82a39adc021620c106582f006c2905` |
| `scripts/rollback.sh` | Manual rollback; not run on any host | `e5211116bf6394ffb5dceabf1e4578b96f594f80001ce53b67b5dc4b773934fe` |
| `scripts/uninstall.sh` | Uninstall of the NEW service only; not run on any host | `b1b76bcf9b13a93b14d1036773c8742364c134bdc52ac5a88453dea6073a4532` |
| `README.md` | Operator reference | `ea97ed293fb2e4b93bdd4d73626cc407fcca991eba10b23deb4da0a72b19797e` |
| `guides/INSTALLATION.md` | Operator guide | `365edb63a18130b6a274446bde24bc0375ef100cd06fead7515e54803b479814` |
| `guides/UPGRADE.md` | Operator guide | `f274d3007463889d3c102ab10ed892e1ba9f5516347931ba7b4f7ff07817a01c` |
| `guides/ROLLBACK_UNINSTALL.md` | Operator guide | `304544c168e955591223279dc65d1d1f1de1a963cddd0d0757d6b84d7b4d6526` |
| `guides/SECURITY.md` | Operator guide | `e43e389037173d8166947d416331f83a93bb5f9e4dcc18ae4ac9a4dea7357ad6` |
| `guides/TROUBLESHOOTING.md` | Operator guide | `bcac55eb2e6fae366f0ed09737d861e7a9a7ad79b6f1c7d8ea11653ee4651bd2` |
| `authentication.test.js` | Local validation only | `4e1a367dde474350e02f5db25234e1370d5a21965f44692a78340f63a6d4b85c` |
| `configuration.test.js` | Local validation only | `064fc30247921796146c778c06f96ca3b2af70f7990175fee3003ef2a6a36cb9` |
| `protocol.test.js` | Local validation only | `6385fb68fe4f934d756024e8a7cb165e2bfe5e1b8603e9b0f525ad46ab43fcc0` |
| `server.test.js` | Local loopback-socket validation only | `1fa239df9f89d6239ddfbf75ef8d4ec829d03595f76c8b4d00b505d02a5dde93` |
| `database.test.js` | Disposable embedded PostgreSQL validation; dev dependency only | `4ce3b066babe7db690e0c1aae5320656cc1e6a060d6e61bbe19d6f9be1b7c67b` |

Package entries outside `services/chat-gateway/`:

| Package path | Requirement | SHA-256 |
|---|---|---|
| `docs/websocket/sql/20261221_delivery_presence.sql` | Prepared additive SQL, revision 2 (hardened, activation OFF by default); NOT applied to LIVE; path kept for the test fixture | `177803c06a4c6a0863cb3e23646dfaed1ab843c9acb0cf043567afd3c6ec3b15` |
| `docs/websocket/sql/20261221_delivery_presence_rollback.sql` | Prepared destructive rollback for the SQL above; guarded and transactional; NOT run anywhere but disposable tests | `7755cb94d19319fb2aecb04bab6f0ddbca133839ce0613b1da9e660854efce70` |
| `REPORT.md` | Current isolated gateway audit report | `cd879db0c4e0d1b11b6c139605bb23f8ce375a7fd8a217cb2a06d56d115cab75` |

Minimum runtime payload: `server-secure.js`, `configuration.js`, `authentication.js`, `protocol.js`, `delivery.js`, `guest-delivery.js`, `package.json` and `package-lock.json`. The package contains no `bun.lock`, no `.env`, no credentials, no repository metadata, no web bundle and no prebuilt `node_modules`; do not add any. Templates are separate operator installation inputs; tests/reference may accompany a controlled release. Verify hashes before and after transfer. No VPS transfer or deployment occurred.

### Related web source fingerprints (NOT Node service payload)

| Repository path | SHA-256 |
|---|---|
| `src/lib/chat/gateway-session.ts` | `1f4b905c1b7fd279f03b3a706f59feffcdd7be4706e683fc8d0a7c30421ea821` |
| `src/lib/chat/gateway.ts` | `7c035d9858304857e8e2b5b8b447fbf8e4091bba200f78b15c459c42e421e3d8` |
| `src/hooks/use-yaarzo-chat.ts` | `59c07f040236a961a0d7d70f552e7e50f62410fe6cc1cca46acc69fcdfe9caf5` |
| `src/lib/chat/chat.functions.ts` | `e1bb80d3e44caa1dcbd5919a25a600ef94de86772906a3198d3f791953cd9511` |
| `src/lib/chat/device-presence.ts` (application-side activation switch) | `9d3c3772b2434903f2674dda7ee5ce59b3caed07290f828df3800d2dbf5f3c7a` |
| `src/lib/system/configuration.server.ts` | `d921dc58740b046c3e271bfa847da345d0a2d1c9f20cf55a1d4ad404f9c720c2` |
| `src/components/admin/gateway-verification.tsx` | `029e453265f3e1597a5dc65fd7b00bfa5fe91877fc5d283e613f9deef1157758` |
| `src/components/admin/websocket-setup.tsx` | `752a7f14d7ce0168230d4ab5e7c462978bffd05999a3a769d979340dacc54338` |
| `src/lib/system/websocket-setup.ts` | `1aee0f3b6eb4f698bf469884d71e5ddbfca3e2080d05f4d2088f210a0e989847` |
| `src/lib/system/websocket-setup.functions.ts` | `0aa23b0eea05faa282a41dcb3e242e55e5a478d1a26258cbc80cf1daf7f2303c` |

Web source is recorded for compatibility only. It must stay in the existing TanStack app and must NOT be copied into the Node service or published/activated by this task. Other imported web modules remain part of the normal application build; this table is not a standalone web release inventory.

## Installation workflow (verified npm path only)

1. Node 22+ and npm on the gateway host; confirm `/usr/bin/node` is that Node.
2. Verify the package SHA-256 above, extract, and run `sha256sum -c SHA256SUMS` in the extracted root.
3. Development/verification checkout: `npm ci`, then `npm test` (39 scenarios). Production release directory: `npm ci --omit=dev` with the unmodified `package-lock.json`.
4. Start with `npm start` (`node server-secure.js`) under the dedicated service. The portable installer `scripts/install.sh --apply` performs step 3's production install itself; it was not run on any host.

## Dependencies and runtime

| Direct dependency | Declared range | Frozen version |
|---|---|---|
| `@supabase/supabase-js` | `^2.120.1` | `2.120.1` |
| `jose` | `^6.1.0` | `6.3.1` |
| `ws` | `^8.18.3` | `8.23.4` |

Locked transitive dependencies: Supabase auth/functions/postgrest/realtime/storage packages `2.120.1`, `@supabase/phoenix` `0.4.5`, `iceberg-js` `0.8.1`, `tslib` `2.8.1`. Optional peers are recorded in the npm lockfile; no optional native peer is required by this source. Use `npm ci --omit=dev` for production, not fresh unconstrained dependency resolution; `npm ci` then `npm test` for a development checkout. Node 22+ and npm are the only installation prerequisites. Recorded clean-install verification used Node `v22.24.0` and npm `10.9.9` (see `NPM_INSTALLER_TEST_REPORT.md`); VPS tools were not inspected. Validate the actual Node executable and global Web Crypto support before deployment.

From `/opt/yaarzo-chat`, startup command is `node server-secure.js` (equivalent package command: `npm start`). Dedicated service template uses `/usr/bin/node /opt/yaarzo-chat/server-secure.js`. No transpilation/web build is needed for the gateway. See `NPM_INSTALLER_TEST_REPORT.md` for the 29-scenario clean-install, startup and isolated upgrade/rollback evidence. Those are local/disposable-fixture results, not hosted acceptance.

## Environment contract

All settings belong in a private environment file, never chat, repository, client bundle or Files. The template reads `/etc/yaarzo-chat.env`; recommended ownership root with mode `0600`, dedicated unprivileged service user. The code's Node credential name differs from the web host's `YAARZO_SUPABASE_SERVICE_ROLE_KEY`; provision the approved original-project secret under the service's exact name, without printing it.

| Name | Required / value rule |
|---|---|
| `SUPABASE_URL` | Required; original approved Supabase URL, valid URL used for Auth issuer/JWKS and RPCs |
| `SUPABASE_SERVICE_ROLE_KEY` | Required private server credential for that SAME project; no alternate project or public exposure |
| `SUPABASE_PUBLISHABLE_KEY` | Required matching public key; user-scoped typing client uses access token |
| `CHAT_ALLOWED_ORIGINS` | Required comma-separated exact approved browser origins; no wildcard, no trailing path; include only approved testing hosts |
| `HOST` | Explicit `127.0.0.1`; avoid public direct binding |
| `PORT` | Default `3002`; inspect current occupancy; use a free loopback port for parallel test deployment and update every upstream consistently |
| `CHAT_PATH` | Default `/chat`; exact upgrade path plus trailing slash accepted; `/secure-test` compatibility also accepted by server |
| `CHAT_GUESTS_ENABLED` | Leave absent/false; do not enable before separate hosted guest acceptance |
| `CHAT_AUTH_MODE` | Optional; `jwks` (default, ES256/RS256 via project JWKS) or `auth-server` (legacy symmetric tokens verified online by Supabase Auth). Any other value fails startup |
| `CHAT_GATEWAY_TICKET_SECRET` | Optional for registered-user startup; only needed with separately verified guests, at least 32 characters and matching private app signing secret |

Do not set `VITE_CHAT_GATEWAY_CHAT_ENABLED=true`, override runtime `chatEnabled` or remove admin activation guards during reconciliation or deployment preparation.

## Existing database dependencies (verify later, read-only first)

No migration payload is part of this manifest. Existing RPC contracts: `chat_list_messages`, `chat_send_message`, `chat_heartbeat`, `chat_can_send_typing`, `chat_mark_read`, `chat_edit_message`, `chat_delete_message`. Tables directly read/updated: `chat_rooms`, `chat_conversation_members`, `chat_user_blocks`, `chat_user_presence`, `chat_messages`. User-token typing must respect its real grants/RLS; privileged RPCs must enforce actor/target permissions. Existing canonical history and attachment access continue through the app/Supabase. Do not execute installation drafts to fill a gap on LIVE.

## HTTP health and upgrade routes

- Loopback `GET http://127.0.0.1:<selected-port>/health`: 200 JSON `{"status":"ok","service":"chat-gateway","protocol":3}` (corrected 2026-12-21 to match `server-secure.js`; an earlier revision of this line named `yaarzo-chat-gateway`). Liveness only; not proof of Auth or delivery.
- Loopback `/ready`: 200/503 depending on `chat_gateway_dependencies` and shutdown state. JSON includes `protocol:3`, `acceptanceVerified:false`, `guestsEnabled:false` with guests off. Dependency readiness is not complete hosted feature acceptance.
- Prepared public TLS mappings: `/chat` → same upstream path; `/chat-health` → `/health`; `/chat-ready` → `/ready`. Existing `/secure-test` must remain unchanged until an authorized cutover.
- Upgrade proxy requires HTTP/1.1, Upgrade and Connection headers, Host and trusted `X-Real-IP`, proxy buffering off and 90-second read/send timeouts. Keep upstream loopback-only; certificate/hostname and exact origin must be tested.
- Template defines exact `/chat`, not `/chat/`; server accepts both. Do not assume Nginx exposes the trailing-slash variant unless an additive matching location is deliberately provided.
- Yaarzo VPS: the dedicated port is `3012` and the route file is `vps/nginx-yaarzo-chat.conf`; see `vps/YAARZO_VPS_DEPLOYMENT_RUNBOOK.md`. For any other host: if 3002 is occupied, **do not start the template blindly**: inspect owner and choose a separate test port, adjust `PORT` plus all three new proxy upstreams. Keep public root/3001, existing `/secure-test` and every multiplayer/Socket.IO location untouched. Never replace the whole TLS server config.

## Dedicated systemd requirements

Template `deploy/yaarzo-chat.service`: dedicated `yaarzo-chat` user/group, working directory `/opt/yaarzo-chat`, private env file, Node command above, network-online ordering, restart-on-failure (5 seconds), 10-second stop timeout, `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ProtectHome=true`. Install location would be `/etc/systemd/system/yaarzo-chat.service`; create least-privilege user and readable source first. Confirm `/usr/bin/node` exists and dependencies are readable within hardening rules. Keep source/config root-owned; no write access needed by runtime.

Under a later authorized deployment, validate unit and Nginx config, check ports, then controlled start/reload and SIGTERM/restart acceptance. None of these VPS commands ran in this task. One test instance only; no shared fanout/presence exists for replicas.

## Missing configuration/evidence before execution

Actual VPS source hashes; Nginx TLS locations/upstreams; 3002 owner and free port; service/process owner; Node/npm paths and versions; installed files/permissions; approved exact origins; original-project private credentials; current JWT signing algorithm; real RPC/table grants and privacy contracts; authorized A/B/C sessions; controlled write-test permission and non-destructive cleanup plan. Guest gateway source and isolated mixed-identity tests are implemented; real hosted acceptance remains unfinished; opt-in multi-room leases are now verified locally.

## New database prerequisite

Revision 2 of the SQL is documented in `DELIVERY_PRESENCE_MIGRATION.md` (privilege matrix, activation switch, rollback). Applying it activates nothing; `/ready` stays 503 until the database owner turns the switch on.

The SQL file remains prepared-only in this release and was not applied by this audit. Read-only catalogue checks on 2026-12-25 found its three tables and the activation switch OFF; older statements that the tables are absent are historical. Controlled testing requires a separately authorized isolated Supabase target with original chat contracts and this additive schema. PGlite 0.6.3 is declared only as a gateway development/test dependency and is not needed for production runtime. See SOURCE_GAPS_FINAL_REPORT.md for the current evidence boundary.

## Evidence classes (keep distinct)

- **Local tests:** gateway `npm test` (39) and the application suite; loopback sockets, signed test JWTs, Supabase responses are fixtures.
- **Disposable fixtures:** embedded PGlite PostgreSQL executing the prepared SQL; isolated installer upgrade/rollback harness. Nothing durable, nothing hosted.
- **Hosted acceptance:** real VPS, Nginx/TLS, isolated Supabase with the additive SQL, authorized A/B/C accounts. **None executed.**

## Guest continuation package entries

- `services/chat-gateway/guest-delivery.js` — `6fdb137af16395635a73f85e24b3d49e1420d561925069828bb2040b551b821c`
- `services/chat-gateway/guest.test.js` — `059b59b62e47737230bc815ef27bff29382175bb46399e7a1e4f8de841eae0ec`
- `docs/platform-audit/guest-gateway.sql` — `189ece2fed1b6c0380e270a572ec6c72e06f052a32c4a510602e0f186d23f3d8`
- `docs/platform-audit/guest-mixed-state.sql` — `8004ece065cb1cbbd34f3dc14ae63df7ffd09bb539de2f294942b7a3949d98ee`

Guest extensions use the existing database activation switch, left OFF. The archive is prepared for separately authorized controlled testing; extracting it does not authorize any production migration or activation.

Current in-scope completion: 41 tests, including four directional DM pairs, active-session permissions and immediate member revalidation. The archive also includes docs/platform-audit/messaging-permission-contract.sql for self-contained isolated tests. No deployment or production activation.
