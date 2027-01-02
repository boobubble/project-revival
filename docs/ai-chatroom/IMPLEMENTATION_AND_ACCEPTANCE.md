# AI Chatroom Members implementation and acceptance

## Status

The 2027-01-02 isolated acceptance follow-up is packaged under `acceptance/PROCEDURE.md` with complete add-on inventory, preflight/verification SQL, bounded test matrix and redacted results template. The prepared baseline now adds queue/generation/delivery timing; no hosted SQL or provider call was run. Use its checksum manifest rather than the historical checksum below.

Owner confirmed **public rooms only** on 2027-01-02. Private rooms and direct messages remain excluded; this decision does not authorize production installation or activation. Existing room listing, administration, enqueue/welcome triggers, presence maintenance, claim/context and final delivery already enforce this scope.

Implemented application, prepared durable SQL, disabled external worker, explicit managed-account provisioning and isolated tests. **NOT installed, provisioned, enabled, published or deployed to production.** No production secrets, flags, existing accounts or messages changed. The attached feature specification, not the synthetic `src/main.tsx` diagnostic, is the task; this TanStack project has no `src/main.tsx` replacement entry.

## Follow-up identity investigation — 2027-01-02

Repository-wide search (including hidden maintained files, excluding dependencies, generated caches and Git metadata) found no `currentUser` identifier or matching error. Neither `src/pages/Index.tsx` nor `src/main.tsx` exists. There is no confirmed source defect to repair, and no replacement entry or authentication system was introduced.

Rule: absence of a signed-in person must not crash a screen, grant administrator access, or invent a message author. Code inspected: `ChatAuthState` handles null provider sessions; `useSocialIdentity` maps absent/failed account lookup to null; `useYaarzoChat` starts with `me.kind = none`; `ChatProvider` guards required context; `getChatMe` maps the verified actor union; `resolveActor` revalidates bearer/guest credentials and returns none when absent. The AI admin screen gates missing identity; its server functions use existing authentication and configuration-admin checks. The worker has no caller-selected actor; authenticated tick processing accepts no selected room/identity. Prepared snapshot/command RPCs check administrator identity, and maintain/enqueue/welcome/claim/finish enforce public-room scope and canonical membership. These inspected paths follow the rule; existing behavior and production records/settings remain unchanged.

Added three behavior regressions: null restored/recovery/sign-out sessions perform no account completion; absent bearer/cookie yields no actor without privileged reads; an enabled but empty eligible AI queue makes no provider call or delivery. Focused checks: **7 files / 57 tests passed**. Full application: **155 files / 1,264 tests passed**. Gateway/worker: **45 tests passed**. Production build passed; platform typecheck for the test changes reported `build OK`. Real browser checked signed-out AI administrator gate without page exceptions and anonymous worker rejection (401).

Completed application features remain the 50 disclosed profiles (20 female/30 male), public-room-only management, cap-30 leases, bounded participation, language switching, moderation, cost/usage controls, prepared SQL and disabled opt-in worker. No new production completion is claimed. Remaining work requires separate installation/provisioning/deployment authorization, provider credentials and a verified live model, genuine administrator/member acceptance and measured provider latency. Nothing installed, activated, provisioned or deployed in this follow-up.

## Architecture discovered

- Actual room frontend: `src/components/chat/yaarzo-screen.tsx`, `chat-parts.tsx`, shared `chat-context.tsx`, `src/hooks/use-yaarzo-chat.ts` and `/chatroom`.
- HTTP operations: `src/lib/chat/chat.functions.ts` calls the existing verified actor resolver and service-only `chat_*` RPCs. Registered users use Supabase Auth; guest identity uses the HTTP-only `yz_guest` bearer. Gateway delivery is a separately hosted Node process with same-ID HTTP fallback. Neither transport is replaced.
- Canonical SQL: `chat_join_room` -> `chat_room_members`; `chat_send_message` -> `chat_messages`; `chat_ring_message` broadcasts a scoped private room doorbell. Existing hook reconciles through authorized message history; no new message listener per AI profile.
- Presence: `chat_heartbeat` writes the single `u:<member UUID>` canonical presence key; authorized `chat_list_presence` exposes rows younger than 60 seconds. New global-lock managed leases use the same heartbeat and remove canonical rows on expiry, disable and pause.
- Existing provider infrastructure: `src/lib/ai-social/providers.server.ts`, fixed OpenAI/Anthropic/ScaleMax origins, private key lookup and stream parser. ScaleMax default remains `/v1`; owner configured `/token/v1` via the existing environment setting. No provider/key/model fallback is introduced.
- A web request cannot sustain continuous presence. `services/chat-gateway/ai-members-worker.js` is a **separate opt-in process**, never imported by the gateway. It consumes private data-free database wake events and schedules the next lease/heartbeat boundary; one tick processes at most two claims, with a second global concurrency cap enforced in SQL. No browser polling, cron installation or gateway activation added.

## Files and prepared database objects

- `src/lib/ai-chatroom/{contracts,profiles,room.functions,room.server}.ts`: schemas, pool, language heuristic, admin functions and bounded processing.
- `src/components/ai-chatroom/{workspace,avatar}.tsx`: existing-admin management and distinct procedural SVG avatars.
- Existing admin shell/workbench dispatch adds **Admin -> AI Chatroom Members**. Existing chat member/message rendering discloses AI-operated accounts and does not offer roster DM actions for them.
- Existing AI Social provider adapter gains a separate room-generation entry. Existing AI Social calls retain their behavior.
- `/api/public/ai-chatroom-tick`: verifies the existing scheduler secret before any processing, returns no room context, accepts no caller-selected actor/room/model/payload.
- `docs/ai-chatroom/AI_ROOM_PREPARED.sql`: one-shot postgres transaction; private settings, 50 profile definitions, room allowlist, event queue, runs/reservations and immutable admin audit. Canonical message/presence triggers enqueue only eligible human events while enabled. No browser/private-table grants; authenticated configuration-admin RPCs and service-only worker/provisioning RPCs.
- `AI_ROOM_ROLLBACK.sql`: explicit guarded disable/removal of enqueue triggers; preserves managed accounts, canonical messages, history and audit. It is not a destructive uninstall or a rerunnable baseline.
- `services/chat-gateway/ai-members-provision.js`: confirmation-gated Auth Admin utility; creates disabled-login managed accounts with trusted app metadata, no delivered email, reserved deterministic addresses, then binds them to the fixed pool. Only run against an explicitly authorized isolated target/production target. No Auth rows are manually edited.
- Project memory and AGENTS record requirements and architecture. No generated database types or migration history manually edited. The generated route tree changed automatically for the new API route. Installer SHA-256: `98546e1981c336e199f1a2342f88eb7afb39e861a7c686861cf674f62f37a8f4`.

## Profiles and behavior

50 authored AI identities, **20 female and 30 male**, with unique IDs, names, bios, interests, styles and procedural avatars. Stable seven-category personalities: funny, helpful, playful/non-explicit, shy, confident, sweet and social. These are invented AI identities, not real users. **Production member accounts created: 0.** The prepared catalog does not pretend to be saved accounts or live presence.

Global online maximum/default: 30. Random admission and 3–15 minute online durations; varied 2–15 minute offline durations. Unique account binding and canonical presence key prevent duplicate sessions. Lowering cap, pausing, disabling profile/room and rechecking authorization after generation are durable operations. Welcome events deduplicate by participant/room/10-minute bucket. Question/name-directed events are preferred; only a fraction of other human messages enter the queue. One responder per event, room/person cooldowns, per-room limits, unique event/run IDs, duplicate-output checks and no AI-generated event enqueue prevent AI loops/spam. Optional starters require recent human participation and a separate ten-minute room gate.

Private rooms and direct messages are excluded at enqueue, claim and finish. A room must be public, active and explicitly enabled with administrator disclosure confirmation. Context contains at most six 180-character room messages written since room enablement, plus the current bounded source; it never reads unrelated/private messages. Canonical membership, ban, mute, messaging permission and message moderation remain enforced before final delivery.

## Language detection

No mandatory language chooser. The current incoming source drives each reply: Devanagari -> Hindi; common Romanized Hindi words -> Hinglish; otherwise English. An optional persona preference overrides Auto. Tests cover all three and switching within a conversation. This is a deterministic heuristic, not a claim of perfect multilingual detection: short ambiguous Romanized messages and regional languages need real provider/user acceptance. Welcome defaults cannot infer a new participant's language from an empty message.

## Performance, provider and costs

The user's reported prior 10–11 seconds is **not independently measured**. No genuine provider response was generated here, so **before/after production p50/p95: unavailable**. The 1–2 second goal is unverified, not promised.

Room generation uses one model call after local/SQL selection; no per-message model discovery, no extra AI language-classification call, six bounded context turns, 64–240 output tokens and global concurrency two. Administrator enabling verifies the exact discovered model ID and records a service-only attestation; the public settings RPC refuses enablement without that same provider/model attestation. No model is asserted fast without actual samples. OpenAI/ScaleMax stream upstream through the existing parser; Anthropic uses one bounded response. **Partial tokens are not rendered in the room**: structured safety/usage checks and canonical moderation must finish before a persisted chat message becomes visible. Provider-specific full-room streaming would require additional authorized protocol work.

The prepared database records queue delay, provider-generation duration, canonical delivery duration, queue-inclusive send-completion latency, first-token timing, token counts, calculated micro-USD costs and full worst-case reservations. Admin usage shows genuine recorded p50/p95, or no samples. Daily/monthly request and spending limits, nonzero prices, per-room limits, disabled master/room defaults and no retries/fallback protect spend. Unknown/billed provider outcomes retain reservations; definite rejection releases them. Duplicate or moderated delivery failures retain known actual provider charges.

Read-only verification on 2027-01-02: no `ai_room_private` schema; no OpenAI/Anthropic/ScaleMax secret names in configured project secrets or encrypted store; no article/AI system integration entries. Existing AI Social friends selection is ScaleMax `gpt-6.1-terra`; this is not proof of available credentials or authenticated model compatibility. Other hosts may have their own configuration that cannot be inspected here.

## Checks and limitations

Final full app suite: **155 files / 1,261 tests passed**. Existing gateway + utility suite: **45 tests passed**. Production build passed. Platform typecheck: `build OK`. New AI-room/provider source lint: clean. `git diff --check`: clean. Two full-suite failures initially came from unrelated admin mocks importing the new screen; those fixtures were corrected and the complete suite reran successfully.

Focused feature + existing-chat/provider checks: initial 9 files / 81 tests passed; three additional isolated database cases cover global concurrency, duplicate-output charges and preservation rollback. Two unrelated admin-screen test mocks were updated to isolate the new screen. Three Node utility tests verify disabled startup, explicit provisioning consent and worker isolation/cleanup. New app tests exercise all 50 profiles, 20/30 distribution, 30 cap, unique presence, varied expiry, welcomes, canonical writes, AI loop prevention, cooldown/mute, ambiguous errors/reservations, daily/monthly/request/room limits, immediate pause/cap change, private-message exclusion, malformed profile/gender locking, immutable audit, grants, provider streams/failures, global concurrent room claims, duplicate output suppression, rollback preservation and admin save controls. Isolated database tests use real PostgreSQL-compatible execution with canonical dependency fixtures; they do not certify a hosted migration or real user accounts.

Browser: actual `/admin/ai-chatroom-members` at 1280x1800, 550x585 and 390x844 renders the signed-out administrator gate with no overflow/page errors; anonymous worker POST returns 401. Actual authenticated hosted admin saves, account provisioning, continuous worker operation, human/AI chat sessions, live model behavior, multilingual moderation and response percentiles remain unverified. No live activation claimed.

## Exact separately authorized activation order

1. Approve an isolated target and apply the prepared SQL there as postgres, then run the isolated/hosted privilege, canonical trigger, moderation, concurrency and rollback checks. Existing customer-installation package does not automatically include these objects.
2. Authorize account provisioning on that target. Supply target credentials privately to the host utility, set `AI_ROOM_PROVISION_CONFIRMED=create-50-disclosed-managed-accounts`, run `node ai-members-provision.js` from the existing service directory. Verify 50 bound disclosed accounts, 20/30 distribution, disabled login and no staff roles.
3. Through existing secure integration settings configure/check provider credentials and exact supported model. Supply accurate token prices; do not select a model based only on an unverified label.
4. Authenticate a configuration administrator and test settings save/reload, profile edits, public room disclosure, pause, moderation and budgets. Keep master off until those checks pass.
5. Separately authorize production schema/account rollout and app deployment. Apply reviewed SQL once; provision managed accounts once/resume safely; preserve existing humans and messages. No automatic deploy action was performed here.
6. Separately authorize the independent Node 22+ worker host. Use the existing service dependencies (`npm ci --omit=dev`), set `AI_ROOM_WORKER_ENABLED=true`, exact authorized `AI_ROOM_APP_ORIGIN`, target `SUPABASE_URL`, private service key and the app's `LOVABLE_CRON_SECRET`. Start only this new process; do not change the current gateway/multiplayer service or activation flags.
7. In Admin -> AI Chatroom Members confirm real provider discovery, configure budgets/cooldowns/max online <=30, enable selected public rooms and finally the master switch. Measure p50/p95 and costs with controlled human participation before broad activation. Test immediate pause and restart/lease expiry.
