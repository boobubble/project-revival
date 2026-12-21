# Yaarzo chat gateway — VPS deployment runbook (PREPARED, NOT DEPLOYED)

Date: 2026-12-21 UTC.

**Status: instructions only.** Nothing in this document was run on the Yaarzo VPS, on Nginx, on any existing service or on the LIVE Supabase project. No file was transferred to the VPS. No production activation flag was changed. No SQL was executed. Deployment has **not** happened and is **not** claimed.

Every command in sections 7 to 9 is for a later, separately authorized operator session on the VPS.

## 1. What was prepared and what was not done

| Item | Prepared here | Done on VPS / LIVE |
|---|---|---|
| Gateway release package, checksum-verified | Yes | Not transferred |
| `/opt/yaarzo-chat` installation commands | Yes | Not run |
| `yaarzo-chat.service` unit | Yes (package template, unchanged) | Not installed |
| Private environment file | Secret-free template only | Not created |
| Nginx route for `wss://ws.yaarzo.com/chat` | Additive snippet | Not installed, Nginx not reloaded |
| Health, readiness and rollback commands | Yes | Not run |
| Delivery/presence SQL | Stays a draft | **Not executed on LIVE** |
| Production activation flags | Untouched | Untouched |
| `yaarzo-ws.service` (port 3001), multiplayer Socket.IO | Untouched | Untouched |

Evidence behind these instructions, kept distinct:

- **Local rehearsal (this workspace, disposable folder, placeholder credentials, Node 24.24.0 / npm 11.21.3 — not the Node 22 target):** package checksum and all `SHA256SUMS` entries verified (rehearsed with the previous package revision, whose seven runtime files are byte-identical to this one); the seven runtime files installed with `npm ci --omit=dev`; environment template rejected while empty and accepted once filled; gateway bound to `127.0.0.1:3012`; `/health` 200; `/ready` 503 against an unreachable placeholder database; WebSocket upgrade 101 for the allowed origin, 403 for a wrong origin or wrong path; clean stop on SIGTERM; logs contained only `gateway_started` / `gateway_stopping`.
- **Local Nginx rehearsal (nginx 1.30.9, plain HTTP, stand-in upstreams):** `nginx -t` passed with the snippet included; `/`, `/health`, `/secure-test` and `/socket.io/` still reached their stand-in upstreams; `/chat-health`, `/chat-ready` and the `/chat` upgrade reached the new gateway; removing the include line restored the previous routing.
- **Read-only checks of real systems (no writes):** public `https://ws.yaarzo.com/health` returns `{"status":"ok","service":"yaarzo-ws"}`; `/chat`, `/chat-health` and `/chat-ready` currently return 404 there; the Supabase project publishes one ES256 signing key in its JWKS; a catalogue query on the database (section 10).
- **Not verified:** anything on the VPS itself — real Nginx file, real ports, Node version and path, systemd behaviour, TLS, the 3002 process, multiplayer routes. Step A in section 7 collects this before anything is changed.

## 2. Fixed deployment decisions

| Setting | Value | Reason |
|---|---|---|
| Release | `portable-chat-gateway.zip`, SHA-256 `84b6191aff56ebf48de7bc710f830a618555dfe60278ffcd7211e389f5e500e5` | Latest reconciled npm-compatible package (revision 2: hardened SQL, rollback script and database tests; the seven runtime files are unchanged) |
| Install directory | `/opt/yaarzo-chat` | Dedicated; `/opt/yaarzo-ws` is never touched |
| Service | `yaarzo-chat.service`, user and group `yaarzo-chat` | Dedicated; `yaarzo-ws.service` is never touched |
| Bind | `127.0.0.1:3012` | Dedicated loopback port. 3001 is `yaarzo-ws`; 3002 is reported as the existing secure-test process, so the package default 3002 is **not** used |
| Private environment | `/etc/yaarzo-chat.env`, `root:root`, mode `0600` | Read by systemd only |
| Public WebSocket | `wss://ws.yaarzo.com/chat` | New exact path on the existing hostname |
| Public checks | `https://ws.yaarzo.com/chat-health`, `https://ws.yaarzo.com/chat-ready` | Existing `/health` keeps answering for `yaarzo-ws` |
| Token verification | `CHAT_AUTH_MODE=jwks` | The project's JWKS publishes an ES256 key; confirm with a real sign-in during hosted acceptance |
| Instances | One | No cross-replica fan-out exists |

The portable installer `scripts/install.sh` is **not** used for Yaarzo: it installs to `/opt/community-chat` with `community-chat.service`. The Nginx file produced by `scripts/configure.mjs` is **not** used either: it defines `/health` and `/ready`, which would collide with the existing `yaarzo-ws` health route.

## 3. Exact deployment file list

Operator inputs to transfer to the VPS (4 files):

| File | Source | SHA-256 |
|---|---|---|
| `portable-chat-gateway.zip` | release | `84b6191aff56ebf48de7bc710f830a618555dfe60278ffcd7211e389f5e500e5` |
| `yaarzo-chat.env.template` | `docs/websocket/vps/` | `47e76bbc852c613dfcbe0f531249fb8b6d2e2471778bda250c5963258790d85b` |
| `nginx-yaarzo-chat.conf` | `docs/websocket/vps/` | `9ef25a071c38ab5964989f3dd83183b170184c396cb0cd17ad49038b9e63b7da` |
| `YAARZO_VPS_DEPLOYMENT_RUNBOOK.md` | `docs/websocket/vps/` | listed in the release `SHA256SUMS` |

Files that end up on the VPS:

| Destination | From (inside the package, under `services/chat-gateway/`) | Owner / mode | SHA-256 |
|---|---|---|---|
| `/opt/yaarzo-chat/server-secure.js` | `server-secure.js` | root:root 0644 | `1a03a026a7fb04ecc8ae5381dc76a11f243aab41c5cdd650f820cb7d571335a3` |
| `/opt/yaarzo-chat/configuration.js` | `configuration.js` | root:root 0644 | `b284765a53bb6b7acb6c089a852740df237bcddd1e2287352b0f75de19ed56a1` |
| `/opt/yaarzo-chat/authentication.js` | `authentication.js` | root:root 0644 | `5af0bbe71fd5e6ff4e96f16ec8e7b554710d7bed7c1b179ec498783e8209a577` |
| `/opt/yaarzo-chat/protocol.js` | `protocol.js` | root:root 0644 | `e6a88ca4cbf9c70cc0178c5dba3253435aa9dca20ccd726da3634bcee110874b` |
| `/opt/yaarzo-chat/delivery.js` | `delivery.js` | root:root 0644 | `a51de9de34fd904b510132f2956de2be17d5c2c6d7a64c459dfe329021d4e74b` |
| `/opt/yaarzo-chat/package.json` | `package.json` | root:root 0644 | `aba0e72cefc74766fa18fe3ea37b45a7d39103babd40aa7c9661970b0a207875` |
| `/opt/yaarzo-chat/package-lock.json` | `package-lock.json` | root:root 0644 | `9ad53c72f45484ee83c3a4593455e4f5e22ba2c0191b50e73dfacb2dadf781cd` |
| `/opt/yaarzo-chat/node_modules/` | created on the host by `npm ci --omit=dev` | root:root | from the lockfile |
| `/etc/systemd/system/yaarzo-chat.service` | `deploy/yaarzo-chat.service` | root:root 0644 | `5b8b05d913a623da1b6039a08f85709080e40b89d9b3a0eb36655f298c1e5a11` |
| `/etc/yaarzo-chat.env` | `yaarzo-chat.env.template`, then filled on the host | root:root 0600 | differs once filled; never copied off the host |
| `/etc/nginx/snippets/yaarzo-chat.conf` | `nginx-yaarzo-chat.conf` | root:root 0644 | `9ef25a071c38ab5964989f3dd83183b170184c396cb0cd17ad49038b9e63b7da` |

One existing file is edited: the Nginx site file holding the `ws.yaarzo.com` TLS server block gains exactly one line, `include snippets/yaarzo-chat.conf;`. Nothing else on the host is created or changed. Tests, Docker files, guides, portable scripts and the SQL draft are **not** installed.

## 4. Exact environment-variable requirements

Read from the gateway code (`configuration.js`, `server-secure.js`); these are the only variables it uses.

| Name | Required | Value for Yaarzo | Secret |
|---|---|---|---|
| `HOST` | Set explicitly | `127.0.0.1` | No |
| `PORT` | Set explicitly | `3012` | No |
| `CHAT_PATH` | Set explicitly | `/chat` | No |
| `CHAT_AUTH_MODE` | Set explicitly | `jwks` | No |
| `CHAT_ALLOWED_ORIGINS` | **Required** | Exact approved web origins, comma-separated, no wildcard, no path, no trailing slash. Template holds `https://yaarzo.com`; add another origin only if the site is really served from it | No |
| `SUPABASE_URL` | **Required** | `https://eryvhdthinvdhsbmvwyj.supabase.co` (the existing Yaarzo project; HTTPS origin only) | No |
| `SUPABASE_PUBLISHABLE_KEY` | **Required** | The same public key the web app uses | No (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required** | The existing project's service-role key, typed on the host only | **Yes** |
| `CHAT_GATEWAY_TICKET_SECRET` | Not required | Leave absent. Guest access is hard-disabled in this source | — |

**`APP_CONFIG_ENCRYPTION_KEY` is not required by the gateway.** The gateway source and its package contain no reference to it. It belongs to the web application's Admin configuration store only. Do not put it on the VPS.

Rules for the file: literal unquoted values (no quotes, backticks, `$` or `\`), one `NAME=value` per line, no duplicates. Missing required values, a non-HTTPS origin, a wildcard origin or an unknown `CHAT_AUTH_MODE` stop the service at start. The service-role key must never appear in a shell command, shell history, chat, ticket, repository, web bundle or log; it is typed into the file with an editor.

The web host uses a different name (`SUPABASE_SERVICE_ROLE_KEY` or the optional `YAARZO_SUPABASE_SERVICE_ROLE_KEY` override) for its own copy. The gateway reads only `SUPABASE_SERVICE_ROLE_KEY` from `/etc/yaarzo-chat.env`.

## 5. Dedicated systemd service

`deploy/yaarzo-chat.service` from the package is used unchanged:

```ini
[Unit]
Description=Yaarzo independent chat gateway
After=network-online.target
Wants=network-online.target
[Service]
Type=simple
User=yaarzo-chat
Group=yaarzo-chat
WorkingDirectory=/opt/yaarzo-chat
EnvironmentFile=/etc/yaarzo-chat.env
ExecStart=/usr/bin/node /opt/yaarzo-chat/server-secure.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=10
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
[Install]
WantedBy=multi-user.target
```

It names no other unit, so starting, stopping or removing it cannot affect `yaarzo-ws.service` or the multiplayer service. It requires Node 22+ at `/usr/bin/node`; section 7 step A stops if that is not true. The port comes from the environment file, not from the unit.

## 6. Nginx route (existing routes preserved)

`nginx-yaarzo-chat.conf`, installed as `/etc/nginx/snippets/yaarzo-chat.conf`:

```nginx
location = /chat {
    proxy_pass http://127.0.0.1:3012;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 90s;
    proxy_send_timeout 90s;
    proxy_buffering off;
}
location = /chat-health {
    proxy_pass http://127.0.0.1:3012/health;
}
location = /chat-ready {
    proxy_pass http://127.0.0.1:3012/ready;
}
```

The only change to existing configuration is one line inside the existing `server { ... }` block that has `listen 443 ssl` and `server_name ws.yaarzo.com`:

```nginx
    include snippets/yaarzo-chat.conf;
```

Why existing routes are safe: all three locations are exact matches (`=`). They take over only the three exact paths `/chat`, `/chat-health` and `/chat-ready`, which return 404 on the public host today. `/`, `/health`, `/secure-test`, every Socket.IO / multiplayer location, the certificate and the listen directives are not edited. `/chat/` (trailing slash) and any other path keep going where they go today.

If the VPS sits behind another proxy or CDN, `$remote_addr` is that proxy's address and the gateway's limit of 5 sockets per address would apply to the proxy as a whole. Check this in step A and resolve it before load testing; do not forward an untrusted client-supplied header.

## 7. Installation commands, in execution order

Run as root on the VPS, only after authorization. Each step ends with a check; stop at the first failure and go to section 9. Steps A to E change nothing that is publicly reachable; step F is the first publicly visible change.

### Step A — Read-only preflight (changes nothing)

```sh
node --version                       # must be v22 or newer
command -v node                      # must be /usr/bin/node
npm --version
ss -ltnp | grep -E ':(3001|3002|3012)\b'    # 3012 must NOT be listed
systemctl is-active yaarzo-ws.service       # record: expected "active"
systemctl list-units --type=service --state=running | grep -Ei 'yaarzo|socket|multiplayer|game'
systemctl status yaarzo-chat.service 2>&1 | head -3   # expected: unit not found
ls -ld /opt/yaarzo-chat /etc/yaarzo-chat.env 2>&1     # expected: no such file
id yaarzo-chat 2>&1                                   # expected: no such user
nginx -t
nginx -T 2>/dev/null | grep -nE '^# configuration file|server_name|listen|location|proxy_pass|include' > /root/nginx-baseline-$(date -u +%Y%m%dT%H%M%SZ).txt
nginx -T 2>/dev/null | grep -nE 'location[^{]*/chat(-health|-ready)?[ /{]'   # expected: no output
curl -s https://ws.yaarzo.com/health          # record: {"status":"ok","service":"yaarzo-ws"}
```

Stop and do not continue if: Node is older than 22 or not at `/usr/bin/node`; port 3012 is in use (pick another free loopback port and change `PORT` plus the three `proxy_pass` lines consistently); `/opt/yaarzo-chat`, the unit, the user or the environment file already exist; Nginx already has a `/chat`, `/chat-health` or `/chat-ready` location. From the baseline file, note the path of the site file that contains `server_name ws.yaarzo.com` with `listen 443`; it is `SITE` in step F. Also record how the multiplayer service is reached so it can be re-checked later.

### Step B — Transfer and verify the release

Copy the four operator input files to `/root/yaarzo-chat-stage/` over SSH (`scp` or `sftp`). Then:

```sh
cd /root/yaarzo-chat-stage
sha256sum -c - <<'SUMS'
84b6191aff56ebf48de7bc710f830a618555dfe60278ffcd7211e389f5e500e5  portable-chat-gateway.zip
47e76bbc852c613dfcbe0f531249fb8b6d2e2471778bda250c5963258790d85b  yaarzo-chat.env.template
9ef25a071c38ab5964989f3dd83183b170184c396cb0cd17ad49038b9e63b7da  nginx-yaarzo-chat.conf
SUMS
unzip -q portable-chat-gateway.zip -d pkg
( cd pkg && sha256sum -c SHA256SUMS )        # all 33 lines must end in OK
```

### Step C — Install the gateway files

```sh
useradd --system --no-create-home --shell /usr/sbin/nologin yaarzo-chat
install -d -o root -g root -m 755 /opt/yaarzo-chat
cd /root/yaarzo-chat-stage/pkg/services/chat-gateway
for f in server-secure.js authentication.js configuration.js delivery.js protocol.js package.json package-lock.json; do
  install -o root -g root -m 644 "$f" /opt/yaarzo-chat/"$f"
done
( cd /opt/yaarzo-chat && npm ci --omit=dev )
ls /opt/yaarzo-chat          # 7 files plus node_modules
```

### Step D — Private environment file

```sh
install -o root -g root -m 600 /root/yaarzo-chat-stage/yaarzo-chat.env.template /etc/yaarzo-chat.env
nano /etc/yaarzo-chat.env    # type SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY; confirm CHAT_ALLOWED_ORIGINS
stat -c '%U:%G %a' /etc/yaarzo-chat.env      # must print root:root 600
node /root/yaarzo-chat-stage/pkg/services/chat-gateway/scripts/configure.mjs \
  /etc/yaarzo-chat.env ws.yaarzo.com /root/yaarzo-chat-stage/plan
cat /root/yaarzo-chat-stage/plan/installation.json
```

Never `cat`, `echo`, `grep` or `source` the environment file, and never pass a key on a command line. The validator parses the file without printing or evaluating it and must print `Validated private configuration`; `installation.json` must show `"port": 3012`, `"host": "127.0.0.1"`, the approved origins, `"authMode": "jwks"` and `"deployed": false`. It contains no credential. Ignore the `nginx-chat.conf` it writes next to it (see section 2).

### Step E — Start the dedicated service (loopback only)

```sh
install -o root -g root -m 644 /root/yaarzo-chat-stage/pkg/services/chat-gateway/deploy/yaarzo-chat.service \
  /etc/systemd/system/yaarzo-chat.service
systemd-analyze verify /etc/systemd/system/yaarzo-chat.service
systemctl daemon-reload
systemctl start yaarzo-chat.service
```

Run the loopback checks in section 8.1 now. Only if they pass:

```sh
systemctl enable yaarzo-chat.service
```

`daemon-reload` re-reads unit files and does not restart running services. No command here names `yaarzo-ws.service`.

### Step F — Add the public route (first publicly visible change)

```sh
SITE=/etc/nginx/sites-available/REPLACE_WITH_FILE_FROM_STEP_A
cp -p "$SITE" "/root/$(basename "$SITE").before-yaarzo-chat-$(date -u +%Y%m%dT%H%M%SZ)"
install -o root -g root -m 644 /root/yaarzo-chat-stage/nginx-yaarzo-chat.conf /etc/nginx/snippets/yaarzo-chat.conf
nano "$SITE"     # inside the ws.yaarzo.com "listen 443" server block add:  include snippets/yaarzo-chat.conf;
grep -c 'include snippets/yaarzo-chat.conf;' "$SITE"     # must print 1
nginx -t                                                 # must succeed; otherwise go to section 9.1 and do NOT reload
systemctl reload nginx                                   # reload, never restart
```

Then run the public checks in section 8.2. Stop here: the web application's chat activation stays OFF.

## 8. Health and readiness checks

### 8.1 Loopback, after step E

```sh
systemctl is-active yaarzo-chat.service                    # active
ss -ltnp | grep ':3012'                                    # 127.0.0.1:3012 only, never 0.0.0.0
curl -s -w ' [%{http_code}]\n' http://127.0.0.1:3012/health
curl -s -w ' [%{http_code}]\n' http://127.0.0.1:3012/ready
journalctl -u yaarzo-chat.service -n 20 --no-pager
systemctl is-active yaarzo-ws.service                      # still active, same as step A
curl -s https://ws.yaarzo.com/health                       # still service "yaarzo-ws"
```

Expected:

- `/health` → `{"status":"ok","service":"chat-gateway","protocol":3} [200]`. Liveness only.
- `/ready` → **`[503]` with `"ready":false`** while the delivery/presence SQL is absent from the database the gateway points at, or present with its activation switch OFF (section 10). This is the expected result against the LIVE project today and is not an installation fault. `[200]` with `"ready":true` appears only when that prerequisite exists; even then `"acceptanceVerified"` is always `false`.
- Journal: `{"event":"gateway_started","service":"chat-gateway"}` and nothing containing a key, token or user identity.

### 8.2 Public, after step F

```sh
curl -s -w ' [%{http_code}]\n' https://ws.yaarzo.com/health          # unchanged: service "yaarzo-ws" [200]
curl -s -w ' [%{http_code}]\n' https://ws.yaarzo.com/chat-health     # service "chat-gateway" [200]
curl -s -w ' [%{http_code}]\n' https://ws.yaarzo.com/chat-ready      # [503] until section 10 is satisfied
hs() { curl -s -i -N -m 3 --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H "Sec-WebSocket-Key: $(openssl rand -base64 16)" -H "Origin: $1" "$2" | head -1; }
hs https://yaarzo.com     https://ws.yaarzo.com/chat      # HTTP/1.1 101 Switching Protocols
hs https://evil.example   https://ws.yaarzo.com/chat      # HTTP/1.1 403 Forbidden
```

The 101 test opens an unauthenticated socket that the gateway closes by itself; it sends no token and writes nothing to the database. Then repeat the baseline for the existing services exactly as recorded in step A: the port-3001 consumers, `/secure-test`, and a real multiplayer connection.

None of these checks is chat acceptance. They show that the process runs and the route reaches it.

## 9. Rollback commands

Rollback touches only what this runbook added. It never names `yaarzo-ws.service`, port 3001, the multiplayer service or the database.

### 9.1 Remove the public route

```sh
sed -i '/include snippets\/yaarzo-chat.conf;/d' "$SITE"
grep -c 'include snippets/yaarzo-chat.conf;' "$SITE"     # must print 0
nginx -t && systemctl reload nginx
rm -f /etc/nginx/snippets/yaarzo-chat.conf
curl -s https://ws.yaarzo.com/health                     # service "yaarzo-ws"
curl -s -o /dev/null -w '%{http_code}\n' https://ws.yaarzo.com/chat-health   # back to the step A answer (404)
```

If `nginx -t` fails after an edit, do not reload: Nginx keeps serving the old configuration. Fix the file or compare it with the dated copy made in step F (`diff`), then test again.

### 9.2 Stop and remove the service

```sh
systemctl disable --now yaarzo-chat.service
rm -f /etc/systemd/system/yaarzo-chat.service
systemctl daemon-reload
ss -ltnp | grep ':3012' || echo 'port 3012 released'
systemctl is-active yaarzo-ws.service                    # still active
```

### 9.3 Remove installed files (only when retiring the installation)

```sh
rm -rf /opt/yaarzo-chat /root/yaarzo-chat-stage
shred -u /etc/yaarzo-chat.env
userdel yaarzo-chat
```

Keep 9.3 for last and only with the host owner's agreement; leaving the files in place after 9.1 and 9.2 is harmless and helps inspection.

Not part of rollback, because this runbook never changes them: database schema or rows, the web application, activation flags, DNS, the TLS certificate. Existing chat keeps working through the existing database path before, during and after.

## 10. Database prerequisites

Read-only catalogue check of the existing Yaarzo database on 2026-12-21 (no row data read, nothing written):

| Object the gateway uses | Present | `service_role` access |
|---|---|---|
| `chat_list_messages`, `chat_send_message`, `chat_mark_read`, `chat_edit_message`, `chat_delete_message`, `chat_heartbeat`, `chat_can_send_typing` | Yes, with the argument lists the gateway expects | Execute: yes |
| Tables `chat_rooms`, `chat_conversation_members`, `chat_user_blocks`, `chat_user_presence`, `chat_messages`, `profiles` | Yes | Select: yes |
| `chat_gateway_dependencies` (read by `/ready`) | **No** | — |
| `chat_device_received`, `chat_delivery_state`, `chat_device_lease`, `chat_list_device_presence`, `chat_device_touch` | **No** | — |
| Tables `chat_device_receipts`, `chat_device_presence` | **No** | — |
| `chat_device_settings` and `chat_device_enabled` (added by revision 2 of the draft) | Not checked on LIVE; repeat the name check before any production run | — |

The missing objects are exactly what the draft `docs/websocket/sql/20261221_delivery_presence.sql` (SHA-256 `177803c06a4c6a0863cb3e23646dfaed1ab843c9acb0cf043567afd3c6ec3b15`) would create. That draft was **not** executed against LIVE, is not executed by any command in this runbook, and must not be, until separately authorized after it has passed on an isolated database.

Consequences while it is absent on the database the gateway points at:

- `/ready` returns 503. It also returns 503 after the draft is applied, until the database owner turns the activation switch on (`chat_device_settings.enabled`, OFF by default): applying the draft activates nothing. Privilege matrix, activation and rollback are in `DELIVERY_PRESENCE_MIGRATION.md`; the rollback script is `sql/20261221_delivery_presence_rollback.sql`.
- Device receipts and per-device presence calls fail, so the gateway must not carry member chat.
- The existing seven functions and six tables need no change. No other database change is a prerequisite.

The gateway performs no database write at start-up. Writes happen only when an authenticated member sends through `/chat`, which the web application does not do while its activation stays OFF.

## 11. Hosted acceptance blockers

1. **Authorization** to run sections 7 to 9 on the VPS, by someone with root access. No VPS access exists in this workspace.
2. **VPS facts not yet seen:** Node version and path, whether 3012 is free, what owns 3002, the real Nginx site file and its locations, how multiplayer is routed, whether a CDN or proxy sits in front.
3. **Database prerequisite (section 10):** the delivery/presence SQL has to be approved and proven on an isolated Supabase project first; applying it to LIVE needs its own explicit authorization.
4. **Approved origins:** the exact list for `CHAT_ALLOWED_ORIGINS`, including the address the web application will be published at.
5. **Credentials:** the existing project's service-role key, entered on the host by an authorized person.
6. **Acceptance testing:** authorized accounts A and B plus a third account C for isolation, and permission to send test messages in designated rooms/DMs. `PRODUCTION_ACCEPTANCE_CHECKLIST.md` lists the checks; none has been executed.
7. **Activation:** the web application's chat-over-gateway switch stays OFF and the Admin screen refuses to turn it on until acceptance is recorded. Turning it on is a separate, later decision.

Until all seven are cleared, the correct description of this work is: **deployment instructions prepared; gateway not deployed.**
