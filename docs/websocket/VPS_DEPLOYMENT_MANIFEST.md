# Source-to-VPS deployment manifest

Date: 2026-12-21 UTC. Previous baseline revision: `6d2b1e5095780b06ae4febcd737b092843478b37`. Updated byte fingerprints below cover the portable gateway revision. **Prepared manifest only; not deployed.**
Current verdict: **SOURCE READY FOR CONTROLLED VPS TESTING**, single instance and only after the isolated additive-SQL prerequisite. Not production acceptance. Hosted acceptance: **BLOCKED BY EXTERNAL REQUIREMENT**.

## Exact file set (SHA-256 over original file bytes)

Source root: `services/chat-gateway/`. Future runtime destination: `/opt/yaarzo-chat/`, separate from existing `/opt/yaarzo-ws/`. Preserve subdirectories.

| Relative file | Requirement | SHA-256 |
|---|---|---|
| `server-secure.js` | Runtime entrypoint | `1a03a026a7fb04ecc8ae5381dc76a11f243aab41c5cdd650f820cb7d571335a3` |
| `authentication.js` | Runtime JWT/account verifier | `5af0bbe71fd5e6ff4e96f16ec8e7b554710d7bed7c1b179ec498783e8209a577` |
| `protocol.js` | Runtime authorization/persistence adapter | `e6a88ca4cbf9c70cc0178c5dba3253435aa9dca20ccd726da3634bcee110874b` |
| `package.json` | Node >=22 runtime dependency declarations/start/test scripts | `aba0e72cefc74766fa18fe3ea37b45a7d39103babd40aa7c9661970b0a207875` |
| `package-lock.json` | Reproducible npm dependency resolution and integrity | `9ad53c72f45484ee83c3a4593455e4f5e22ba2c0191b50e73dfacb2dadf781cd` |
| `deploy/nginx-chat.conf` | Additive proxy template; not installed | `e3540ed7c0bf983c97fbac731e732bcb6295e78120f3fdbb2aef54cac99ad4b9` |
| `deploy/yaarzo-chat.service` | Dedicated supervisor template; not installed | `5b8b05d913a623da1b6039a08f85709080e40b89d9b3a0eb36655f298c1e5a11` |
| `README.md` | Operator reference | `02fb6ecb64f11331df5e900975db28dfeaee00fea48b9c434a5cbca076f24203` |
| `protocol.d.ts` | Types/reference; not imported at runtime | `53e9c6b0877ab9a2c00095c90642cf2dab403d7615d54e54d49d30ef7c1e8ada` |
| `authentication.test.js` | Local validation only | `4e1a367dde474350e02f5db25234e1370d5a21965f44692a78340f63a6d4b85c` |
| `protocol.test.js` | Local validation only | `ea7a798b4948ac15ef270e481d0d19dda995a3b8fc44d7107d17abb21f3546a6` |
| `server.test.js` | Local socket validation only | `be2439af0643b5ec4be514e49b0f8ab32b97ab70b6cc09bf4c3ece0153a94a51` |

### Additional gateway payload

| Relative file | Requirement | SHA-256 |
|---|---|---|
| `delivery.js` | Authenticated durable receipt/lease adapter | `a51de9de34fd904b510132f2956de2be17d5c2c6d7a64c459dfe329021d4e74b` |
| `database.test.js` | Disposable PostgreSQL validation; dev dependency only | `6838989132443c453148b35d605b146bdab39d21b10abc8a373ab9b9ac1ff01e` |

Minimum runtime payload is the entrypoint, configuration module, authentication module, protocol module, delivery module, package and lockfile. Templates are separate operator installation inputs; tests/reference may accompany a controlled release. Do not ship `.env`, credentials, repository metadata, web bundles or prebuilt `node_modules`. Verify hashes before and after transfer. Portable distribution is prepared separately; no VPS transfer or deployment occurred.

### Related web source fingerprints (NOT Node service payload)

| Repository path | SHA-256 |
|---|---|
| `src/lib/chat/gateway-session.ts` | `1b3976fcaf54c81573d741dcc786d51357b76253aa839fe0a113d53312463b69` |
| `src/lib/chat/gateway.ts` | `13739cb583269304d660c7ef8084a6744641dfc77dc580ccca9a57c4759a4783` |
| `src/hooks/use-yaarzo-chat.ts` | `557dcd88c30038a8fef6ba1c1b684da5d5386981fa8b54f603a57ac30e74caa7` |
| `src/lib/chat/chat.functions.ts` | `188203a4b08d8d9056f84e8ffbfd8e5785a15ce8c685a84196c267edd9c336e4` |
| `src/lib/system/configuration.server.ts` | `d921dc58740b046c3e271bfa847da345d0a2d1c9f20cf55a1d4ad404f9c720c2` |
| `src/components/admin/gateway-verification.tsx` | `029e453265f3e1597a5dc65fd7b00bfa5fe91877fc5d283e613f9deef1157758` |

Web source is recorded for compatibility only. It must stay in the existing TanStack app and must NOT be copied into the Node service or published/activated by this task. Other imported web modules remain part of the normal application build; this table is not a standalone web release inventory.

## Dependencies and runtime

| Direct dependency | Declared range | Frozen version |
|---|---|---|
| `@supabase/supabase-js` | `^2.120.1` | `2.120.1` |
| `jose` | `^6.1.0` | `6.3.1` |
| `ws` | `^8.18.3` | `8.23.4` |

Locked transitive dependencies: Supabase auth/functions/postgrest/realtime/storage packages `2.120.1`, `@supabase/phoenix` `0.4.5`, `iceberg-js` `0.8.1`, `tslib` `2.8.1`. Optional peers are recorded in the npm lockfile; no optional native peer is required by this source. Use `npm ci --omit=dev` for production, not fresh unconstrained dependency resolution. Bun is not required. Clean-install verification used Node `v22.24.0` and npm `10.9.9` with Bun absent from PATH; VPS tools were not inspected. Validate the actual Node executable and global Web Crypto support before deployment.

From `/opt/yaarzo-chat`, startup command is `node server-secure.js` (equivalent package command: `npm start`). Dedicated service template uses `/usr/bin/node /opt/yaarzo-chat/server-secure.js`. No transpilation/web build is needed for the gateway. See `NPM_INSTALLER_TEST_REPORT.md` for the 29-scenario clean-install, startup and isolated upgrade/rollback evidence.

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
| `CHAT_GUESTS_VERIFIED` | Leave absent/false; do not enable before separate hosted guest acceptance |
| `CHAT_GATEWAY_TICKET_SECRET` | Optional for registered-user startup; only needed with separately verified guests, at least 32 characters and matching private app signing secret |

Do not set `VITE_CHAT_GATEWAY_CHAT_ENABLED=true`, override runtime `chatEnabled` or remove admin activation guards during reconciliation or deployment preparation.

## Existing database dependencies (verify later, read-only first)

No migration payload is part of this manifest. Existing RPC contracts: `chat_list_messages`, `chat_send_message`, `chat_heartbeat`, `chat_can_send_typing`, `chat_mark_read`, `chat_edit_message`, `chat_delete_message`. Tables directly read/updated: `chat_rooms`, `chat_conversation_members`, `chat_user_blocks`, `chat_user_presence`, `chat_messages`. User-token typing must respect its real grants/RLS; privileged RPCs must enforce actor/target permissions. Existing canonical history and attachment access continue through the app/Supabase. Do not execute installation drafts to fill a gap on LIVE.

## HTTP health and upgrade routes

- Loopback `GET http://127.0.0.1:<selected-port>/health`: 200 JSON `{"status":"ok","service":"yaarzo-chat-gateway"}`. Liveness only; not proof of Auth or delivery.
- Loopback `/ready`: 200/503 depending on `chat_gateway_dependencies` and shutdown state. JSON includes `protocol:3`, `acceptanceVerified:false`, `guestsEnabled:false` with guests off. Dependency readiness is not complete hosted feature acceptance.
- Prepared public TLS mappings: `/chat` → same upstream path; `/chat-health` → `/health`; `/chat-ready` → `/ready`. Existing `/secure-test` must remain unchanged until an authorized cutover.
- Upgrade proxy requires HTTP/1.1, Upgrade and Connection headers, Host and trusted `X-Real-IP`, proxy buffering off and 90-second read/send timeouts. Keep upstream loopback-only; certificate/hostname and exact origin must be tested.
- Template defines exact `/chat`, not `/chat/`; server accepts both. Do not assume Nginx exposes the trailing-slash variant unless an additive matching location is deliberately provided.
- If 3002 is occupied, **do not start the template blindly**: inspect owner and choose a separate test port, adjust `PORT` plus all three new proxy upstreams. Keep public root/3001, existing `/secure-test` and every multiplayer/Socket.IO location untouched. Never replace the whole TLS server config.

## Dedicated systemd requirements

Template `deploy/yaarzo-chat.service`: dedicated `yaarzo-chat` user/group, working directory `/opt/yaarzo-chat`, private env file, Node command above, network-online ordering, restart-on-failure (5 seconds), 10-second stop timeout, `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ProtectHome=true`. Install location would be `/etc/systemd/system/yaarzo-chat.service`; create least-privilege user and readable source first. Confirm `/usr/bin/node` exists and dependencies are readable within hardening rules. Keep source/config root-owned; no write access needed by runtime.

Under a later authorized deployment, validate unit and Nginx config, check ports, then controlled start/reload and SIGTERM/restart acceptance. None of these VPS commands ran in this task. One test instance only; no shared fanout/presence exists for replicas.

## Missing configuration/evidence before execution

Actual VPS source hashes; Nginx TLS locations/upstreams; 3002 owner and free port; service/process owner; Node/npm paths and versions; installed files/permissions; approved exact origins; original-project private credentials; current JWT signing algorithm; real RPC/table grants and privacy contracts; authorized A/B/C sessions; controlled write-test permission and non-destructive cleanup plan. Full semantics additionally require durable delivery work and presence edge-case resolution described in the reconciliation.

## New database prerequisite

Prepared SQL `docs/websocket/sql/20261221_delivery_presence.sql` is unapplied to LIVE. Controlled testing requires a separately authorized isolated Supabase target with original chat contracts and this additive schema. PGlite 0.6.3 is declared only as a gateway development/test dependency and is not needed for production runtime. See SOURCE_GAPS_FINAL_REPORT.md for the current evidence boundary.

## Portable additions (not installed on VPS)

| Repository path | SHA-256 |
|---|---|
| `services/chat-gateway/configuration.js` | `b284765a53bb6b7acb6c089a852740df237bcddd1e2287352b0f75de19ed56a1` |
| `services/chat-gateway/Dockerfile` | `295c6d454023a2c7922682465f8652789bc259faec78f9abc174eea3810501d4` |
| `services/chat-gateway/compose.yaml` | `0378f6150c8b94501f6724dc0856f50335b2cbfd53a80bd5611fa1af1ec1cf37` |
| `services/chat-gateway/deploy/community-chat.service` | `9ae43d358083950553f579ac6ef78fa3e254f9a766bf49a7e5725886413e5016` |
| `services/chat-gateway/scripts/configure.mjs` | `a4aa78936d1a56176d96dfd7a91aa5700460ac971f9201722943a454515a7754` |
| `services/chat-gateway/scripts/install.sh` | `688f3a114d859303bccf455bcdde1970af82a39adc021620c106582f006c2905` |
| `services/chat-gateway/configuration.test.js` | `f6a6ecb55f17fd09d8bddc492c77d7d5cb534b2a262aed389d4c5b065901b0d0` |
| `services/chat-gateway/scripts/rollback.sh` | `e5211116bf6394ffb5dceabf1e4578b96f594f80001ce53b67b5dc4b773934fe` |
| `services/chat-gateway/scripts/uninstall.sh` | `b1b76bcf9b13a93b14d1036773c8742364c134bdc52ac5a88453dea6073a4532` |
| `src/components/admin/websocket-setup.tsx` | `752a7f14d7ce0168230d4ab5e7c462978bffd05999a3a769d979340dacc54338` |
| `src/lib/system/websocket-setup.ts` | `1aee0f3b6eb4f698bf469884d71e5ddbfca3e2080d05f4d2088f210a0e989847` |
| `src/lib/system/websocket-setup.functions.ts` | `0aa23b0eea05faa282a41dcb3e242e55e5a478d1a26258cbc80cf1daf7f2303c` |
