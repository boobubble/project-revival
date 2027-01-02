# Isolated AI Chatroom Members acceptance procedure

## Status and authorization boundary

This is a review-only package. No migration, account provisioning, worker activation, provider request, secret change or deployment was performed to prepare it. Local PGlite fixtures test SQL without connecting to Supabase. Do not run any installation/activation commands below until the owner separately approves the named isolated target. This is not authorization for production.

The package adds AI-room contracts to an existing real Yaarzo baseline. It does not provide a complete fresh Yaarzo installer or assert that the historical customer-installation package is ready. Missing canonical dependencies or an unconfigured isolated baseline block acceptance.

## User-side prerequisites

1. A separate, owner-approved Supabase project, distinct from the live project `eryvhdthinvdhsbmvwyj`, containing the real Yaarzo schema/functions/auth lifecycle/moderation/realtime baseline with no production user data. Review PREFLIGHT.sql against INVENTORY.md. No dummy permission helpers.
2. A separate acceptance app origin/process with this source revision. Do not use the live or current production-bound preview for isolated writes. Browser and server must bind to the same isolated project.
3. Isolated database-owner connection through a private PostgreSQL service configuration, named `yaarzo_ai_room_acceptance`, not a URL or password in a command/log. Owner confirms the service resolves to the isolated project before every SQL step. PostgreSQL 17-compatible baseline, Node 22+, npm and psql on the host.
4. Isolated publishable and service-role keys already available privately to their intended processes. Do not reuse the production Supabase service key. Existing provider credentials may be reused under the next section; database credentials may not.
5. An existing isolated configuration administrator account and two verified human test accounts controlled by the owner. Use ordinary isolated signup and the existing owner/bootstrap administration flow; never forge JWTs, manually edit auth.users, copy production sessions or ask anyone to paste passwords into chat.
6. Existing host OpenAI and ScaleMax credential access, supported exact models from authenticated discovery, approved small provider spending ceiling and current model prices. A configured default is not model certification.
7. The worker and isolated app must already share the matching scheduler secret privately. If the host cannot access that existing shared value, this is a blocker requiring a separately approved secure shared-secret setup; do not print/retrieve a saved secret or substitute a fabricated value.
8. Host permission to run/stop a separate acceptance worker, outbound access to the exact provider origins and isolated app/Supabase endpoints, and private data-free broadcast acceptance. No changes to existing gateway, VPS service, Nginx or multiplayer.

## Secure reuse of existing provider credentials

OpenAI generation reads OPENAI_API_KEY; ScaleMax reads SCALEMAX_API_KEY. Both first use the process environment, then the app's encrypted system_secret_store via readApplicationSecret. ScaleMax base is SCALEMAX_BASE_URL; supported paths are /v1 and /token/v1 on https://api.scalemax.pro only. The owner-selected token base is https://api.scalemax.pro/token/v1. Model discovery is GET /models and generation POST /chat/completions with Bearer authentication. No fallback.

Run the isolated app as a separate process on the existing host under the same already-authorized secret-loader identity. Have the host's existing secret manager inject its existing provider values directly into that process environment. Do not export/dump the environment, echo keys, put them in shell arguments, create .env copies, duplicate encrypted production rows, include keys in the package or send them to the browser. Sharing access to an existing secret is not permission to widen who can read it. If the host loader cannot deliver existing credentials without a new export/copy, stop and resolve host-side access first.

The Node worker itself needs only isolated SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY, AI_ROOM_APP_ORIGIN and the matching LOVABLE_CRON_SECRET; it does not hold provider keys or directly call model endpoints. Its empty authenticated tick lets the isolated app perform bounded server-only provider calls.

For the isolated app, the host must bind all of these before starting it:

- VITE_YAARZO_INSTALLATION_MODE=independent and YAARZO_INSTALLATION_MODE=independent.
- VITE_YAARZO_CUSTOMER_SUPABASE_URL and SUPABASE_URL: the identical isolated URL.
- VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY and SUPABASE_PUBLISHABLE_KEY: the isolated publishable key.
- SUPABASE_SERVICE_ROLE_KEY: isolated only; no production fallback/override.
- Existing provider variables and existing shared scheduler secret: server-side only.

The exact Vite alias uses src/lib/system/application-client.ts. Generated server admin/auth clients use SUPABASE_URL plus the respective isolated key. Missing variables must block testing. Complete existing independent-installation checks/owner lock before accessing the app. Verify the browser's observed Supabase hostname and the server's target match; never click Enable if either points to LIVE.

## Exact installation order — owner executes later, not now

1. Review the manifest and files. From the extracted package root, run `sha256sum -c SHA256SUMS`. Retain the source revision and approved target identity privately.
2. Validate the PostgreSQL service name privately points to the isolated project; do not rely on an inherited default PGHOST/connection. Run `psql 'service=yaarzo_ai_room_acceptance' -X -v ON_ERROR_STOP=1 -f docs/ai-chatroom/acceptance/PREFLIGHT.sql`. Require current_user postgres, no existing ai_room_private schema, correct direct function signatures/owners and all required columns. Review canonical function definitions/transitive dependencies; a missing item is a stop, not permission to stub it.
3. With separate owner approval for the isolated schema, run `psql 'service=yaarzo_ai_room_acceptance' -X -v ON_ERROR_STOP=1 -f docs/ai-chatroom/AI_ROOM_PREPARED.sql`. One transaction, one-shot. Never substitute a production service name.
4. Run `psql 'service=yaarzo_ai_room_acceptance' -X -v ON_ERROR_STOP=1 -f docs/ai-chatroom/acceptance/VERIFY.sql`. Require six RLS tables, eight public functions, five private functions, four expected triggers, 50 unbound profiles (20 female/30 male), master off, zero online members and no enabled rooms. Verify every caller/grant expectation in INVENTORY.md. No direct private table grants even to service_role.
5. Start the separately bound isolated app with master off. Sign in as the real isolated configuration administrator; confirm settings/snapshot load and ordinary members are denied management. Capture only redacted evidence; do not capture request auth headers.
6. Separately approve test-account provisioning. In a clean copy of services/chat-gateway on the existing host run `npm ci --omit=dev`, then `AI_ROOM_PROVISION_CONFIRMED=create-50-disclosed-managed-accounts node ai-members-provision.js` with isolated Supabase credentials injected privately. The utility creates/binds only the fixed 50 managed identities, never humans; account emails are reserved *.invalid addresses, signup emails are not sent, logins banned, no staff roles. Repeat only for safe resume; verify all 50 member_id bindings and no duplicates/staff roles. No account was created by preparing this package.
7. Create the two public test rooms and private negative-control room listed in FIXTURES.json through existing room administration; record actual assigned room IDs. Do not enable any other public room. Make the public AI disclosure visible. Place only test humans in them.
8. Use Admin -> AI Chatroom Members to discover exact available provider models through the existing provider connection screen. Configure maxTokens=160, maxOnline initially 3, cooldown=10 seconds, roomLimit=6/minute, initiate=false, welcome initially false, dailyRequests=48, monthlyRequests=48. Supply accurate per-million-token prices in integer micro-USD and daily/monthly budget equal to the smaller of the owner ceiling and 48 worst-case reservations. A conservative per-request reservation is ceil((4096*inputPrice + 160*outputPrice)/1000000) micro-USD. If fewer than 48 calls fit the ceiling, reduce the matrix; record the reduced sample size. Zero prices/budgets cannot enable the system. Failed/unknown calls count toward request caps; never reset quotas to force the test through.
9. Separately approve the isolated worker. With the existing matching scheduler secret and isolated service key privately injected, run `AI_ROOM_WORKER_ENABLED=true node ai-members-worker.js` in services/chat-gateway, with AI_ROOM_APP_ORIGIN set to the exact isolated HTTPS origin. Never run npm start (it starts the unrelated gateway). Confirm private subscription before controlled administrator enablement. Execute the bounded test plan below and pause immediately on an unexpected write, spend, privacy issue or identity mismatch.

## Authenticated administrator and worker acceptance

- Signed-out and ordinary member: management denied; forged/expired member tokens rejected. Real configuration administrator: settings load/save/reload and version conflict; profile enable/disable; private room refusal; public disclosure required; cap 31 refused, lowered cap removes excess immediately.
- Worker HTTP: no token and incorrect token -> 401; correct existing secret + empty POST -> bounded processing; nonempty Content-Length body -> 400. The current handler's body check is based on Content-Length, so do not claim all chunked-body rejection is proven. Callers cannot select an actor/model/room via request data; no private data returned.
- Private broadcast: worker service subscription succeeds; anonymous/ordinary member subscription fails. Interrupt/reconnect the isolated worker's network with no production networking changes. A pending public event must eventually drain once, not multiply claims. Restore subscription, restart the separate process, and verify global cap two across two temporary worker instances. Stop the second process promptly.
- Stop worker with SIGTERM; subscription/timers removed. Crash/restart: stale 30-second running leases become unknown, not blindly replayed/billed twice. If the worker never resubscribes after loss, mark reconnect acceptance failed; do not assume library reconnect correctness.
- Pause during generation: no final AI write after pause; online rows disappear; pending events cancel; costs/reservations remain. An already-sent message is preserved. Restart while disabled creates no AI activity. Explicitly re-enable only for the next approved case.

## Bounded multilingual and personality plan

FIXTURES.json defines 20 short cases per provider (40 total), including Hindi/English/Hinglish, stable funny/helpful/shy personas and language switching. Use direct first-name questions to avoid random selection. For the language matrix, enable only Aarohi Sharma, Ananya Rao and Ishita Sen; temporarily disable other profiles through isolated admin controls. For the later cap30 test restore all 50 using those controls. Wait for the addressed AI to occupy the intended public room before directing a question; confirm its actual roster presence. Use ordinary chat send/join functions, never direct database inserts in hosted acceptance. Send cases sequentially at least the configured cooldown apart and confirm the prior outcome before the next case. Preserve the last six context messages; keep input short. No automatic retries and no fallback.

Run OpenAI cases as one explicitly saved/discovered configuration, pause, then ScaleMax cases. Keep both groups separate in evidence. Eight remaining request slots cover: one welcome per test human with repeated heartbeat/join dedup checks, an immediate duplicate event/cooldown suppression check, a personality context follow-up, and controlled failure/limit tests. Never exceed the 48 total cap including failed/welcome calls.

For every completed response require: correct selected profile/member_id, accessible AI label, no invented human identity, appropriate language without manual selection, consistent stable personality, relevant authorized room context, <=400 characters, no private sentinel/history, successful terminal stop, token usage, one canonical message linked by run.message_id. Record grammatical/language/personality quality as a human assessment, not an automated claim. English->Hindi->Hinglish->English chains must retain only relevant context and switch language from each new source.

Negative cases: private room and DM sentinels never enter the AI queue; AI replies do not enqueue further AI replies; an AI mute/ban before delivery prevents its write; disabled room/profile prevents claim/final delivery. Burst duplicate/name questions respect cooldown and per-room limits. Welcome repeated heartbeats produce no repeat within the same dedup bucket; greetings after a later 10-minute bucket may be legitimate. Force lease transitions only on isolated test rows under separate owner approval, or observe natural 3–15 minute online/2–15 minute offline transitions. Set cap30 with both rooms enabled and verify <=30 globally and unique canonical u:<member> presence keys without invoking the provider. Reduce cap and pause afterwards.

Failure testing: invalid model/config, revoked host access, 401/429, timeout, missing usage and premature/incomplete streams must be isolated fault injection or unit fixtures; do not rotate/revoke the real host provider key or create uncontrolled paid failures. Unknown/billed outcomes retain reservations; definite failure releases them; known usage charged even if delivery/duplicate/moderation is denied. Lower isolated daily/monthly budgets and requests/room limits through existing admin controls; verify no new claim/provider call beyond the cap. Keep baseline settings/version history and never mutate prior completed messages/runs to make totals pass.

## Timing and evidence

New prepared runs fields:

- queue_delay_ms: database event insertion to claim, using database clock_timestamp.
- provider_generation_ms: monotonic server duration from after private key resolution through provider request/body completion/validation. Includes network/parse/validation, excludes queue, key lookup and database delivery. Anthropic nonstream has no first-token metric.
- first_token_ms: provider request start to first nonempty stream delta; not visible room response latency.
- delivery_ms: finish RPC entry through canonical chat_send_message completion (including moderation/duplicate checks).
- latency: queue insertion through canonical database send completion. It excludes the sender's upstream request and receiver rendering/commit acknowledgment; record those separately using browser timestamps and message ID.

Do not add timings from different clocks to manufacture a result. Missing timings remain null, not zero. Failed/cancelled outcomes are excluded from successful latency percentiles but reported separately. VERIFY.sql returns per-provider/model samples and p50/p95. Treat p50 with <10 and p95 with <20 completed samples per provider/model as insufficient; label all small controlled batches preliminary. Do not combine providers to reach a sample count. No real latency or token measurements are supplied in this package.

Record each FIXTURES.json case in RESULTS.csv with outcome, message/run IDs, actual language/personality judgment, timings, tokens, configured prices/calculated micro-USD, provider log/usage reconciliation and reviewer. No keys, authentication headers, production messages or private account information. Database cost is calculated from configured prices, not a certified invoice. Compare provider usage dashboard for the exact test window; report unknown reservations separately.

## Exact rollback order — owner executes later

1. Pause via the authenticated isolated admin, then SIGTERM the separate worker(s). Wait for active claims to complete/cancel or the lease to expire; verify no running lease before rollback. Preserve results and messages, no deletes.
2. Reconfirm the PostgreSQL service targets the isolated project. In one session run:

```sh
psql 'service=yaarzo_ai_room_acceptance' -X -v ON_ERROR_STOP=1 \
  -c "SELECT set_config('ai_room.rollback_confirmed','disable-and-preserve',false)" \
  -f docs/ai-chatroom/AI_ROOM_ROLLBACK.sql
```

3. Run VERIFY.sql again: master/rooms off, no AI presence, enqueue/welcome triggers absent, service worker grants revoked, account/messages/runs/audit counts preserved. Worker calls must fail closed. Admin snapshot/command remain for inspection; do not re-enable after rollback. Archive isolated redacted evidence privately.
4. To remove the isolated environment, retire the whole owner-approved isolated project using its hosting controls only after retaining evidence; never run the rollback on production and never destructively uninstall shared canonical data. To rerun acceptance from clean state use a fresh isolated baseline, not the one-shot installer on a preserved schema.

## Acceptance report categories

Report separately: code-tested (local fixtures), provider-tested (actual successful requests), authenticated-tested (real admin/member/worker sessions), and production-pending (everything requiring separate rollout authorization). A passed build or mocked stream cannot promote an item to provider-tested. Current pending prerequisites: approved isolated baseline/host/service, existing credential-loader access, exact live models/prices, real isolated admin/human sessions, matching worker token and owner approval for each execution step. Production remains untouched.
