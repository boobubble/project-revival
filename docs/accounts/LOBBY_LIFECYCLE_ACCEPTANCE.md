# Lobby lifecycle fixes and acceptance

## Message visibility
The message synchronization effect depended on the entire target object and cleared the timeline whenever the same room was selected with a new object. A delayed pending/retry copy could also replace a persisted row sharing its client ID. Synchronization now uses the stable identity/target key, and an authoritative row cannot be downgraded by optimistic state. Optimistic sends remain immediate; acknowledgement and Realtime/polling copies reconcile by sender and client message ID. Failed timeline rows retain their retry ID. The composer keeps text until acceptance or until a failed timeline row owns the retry; newer typed text is not cleared. Existing identity-based ownership, reply, reaction and message controls remain. Own messages render on the right.

## Logout and signup
Observed implementation gaps: logout did not explicitly end registered presence, drain old heartbeat requests, or clear a guest cookie remaining from an earlier guest-to-account transition. Expired-refresh-token errors could prevent local logout. These paths now have ordered cleanup and local Auth fallback. Identity revision remounts the shared signup fields, preventing prior completion state or form data from being reused. Duplicate-email responses with no identities are not reported as successful registration. Guest identity lookup no longer caches revoked sessions.

The precise cause of the owner's reported registered logout-to-signup failure was not reproduced with a real registered session; these are verified code defects and regression fixes, not proof of that particular runtime failure. Existing profile creation remains idempotent and unchanged; existing accounts and recovery design are preserved.

## Online and Offline circle
Separate ONLINE and OFFLINE sections reuse the existing panel and member actions. The server resolves the caller and checks room access before querying a private RPC. Each page contains up to 25 actual profiles, ordered by updated_at and ID; it excludes the current account, active registered presence, applicable bans and blocked profiles. Only public profile fields are returned. Search covers display names and usernames, paging preserves unique rows, and online IDs are also excluded on the client. Offline DM buttons use the existing permission-checked conversation flow.

At audit time the database had six profiles; live browser checks saw one registered profile online and five offline. No accounts were fabricated. Isolated database and UI tests exercise 25-plus eligible members and pagination.

## Server join notices
A trigger on successfully authorized presence inserts ensures lobby membership and writes a kind=system row with the actual profile username/display name or guest nickname. Tracking is private and serialized by actor; remounts/retries and reconnects within ten minutes do not produce a new notice. Explicit logout/leave ends the tracking session; a genuine later join generates another notice. Normal client sends cannot choose system kind, and browser table inserts and privileged RPC execution remain denied. Existing message broadcasts deliver notices; guests use their existing authorized polling fallback. The timeline renders system rows without normal avatars, reactions, replies or message options.

A data-free private presence doorbell refreshes participant lists on entry, departure and status change. Normal heartbeat-only updates do not broadcast, preventing a feedback loop. Heartbeats stop during logout and in-flight ones drain before presence removal. Abrupt closure/network loss retains the existing 60-second presence expiry and ten-minute join reconnection grace; no unrelated device-presence draft or gateway activation was applied.

## Migrations
- yaarzo-lobby-lifecycle: private join session tracking, authorized join trigger, service-only end-presence and offline roster RPCs, stable profile-order index, internal system-message permission branch.
- yaarzo-lobby-lifecycle-service-policy: explicit service-role-only tracking policy; the newly introduced linter information was resolved.
- yaarzo-lobby-presence-doorbell: data-free private room presence notifications.

All three migrations succeeded on the connected existing database. Live reads confirmed anon/authenticated execution denied and the service-only policy present. RLS remains enabled. No records were deleted except ephemeral presence/session tracking during intended logout; existing messages/accounts/conversations were preserved.

## Changed app files
- src/hooks/use-yaarzo-chat.ts
- src/lib/chat/chat.functions.ts
- src/lib/chat/chat.server.ts
- src/lib/chat/merge-messages.ts
- src/lib/auth/account-actions.ts
- src/components/chat/chat-parts.tsx
- src/components/chat/registration-form.tsx
- src/styles.css
- Added lifecycle database, circle UI and composer tests; extended chat identity, message ownership, merge, send acknowledgement, account and Realtime regression tests; updated existing mocks for new RPC exports.

## Checks
- Full app suite: 111 files, 807 tests passed.
- Final changed test typing: fixed and targeted member tests passed; newest platform entry: build OK.
- Isolated database tests use actual versioned migration files and exercise authorized registered/guest joins, repeat/remount deduplication, logout/rejoin, private RPC denials, ordinary messaging restrictions, 25-member paging, exclusions and source-backed search.
- Live Python Playwright at localhost:8080: guest entry; visible own send and composer acknowledgement; persistence after reload; no duplicate join on reload; reply/cancel; five real offline profiles and search; second guest join observed by first participant; both guest logouts; signup accessible afterward; reserved-name rejection; 390px signup controls. Persisted guest message and observer join rows verified by database read.
- Screenshots reviewed: existing dark circle/layout retained, own guest message right-aligned, other messages left-aligned, system notices centered.

## Limits
Registered live signup/login/logout cycle, two registered accounts' independent identities, registered reactions, and registered offline DM conversation creation could not be browser-tested: the user-managed Supabase connection cannot mint an existing member session for this environment. Unit/integration/database tests cover those available contracts, but do not replace live account acceptance. No new registered accounts or fake recovery emails were created.

No Grupo PHP references were found in app/service source; there is no local integration to exercise and no replacement was introduced. The existing external gateway remains off and untouched. An editor-added html attribute hydration warning appeared in captured preview console logs; the direct browser checks reported no page errors and this unrelated editor markup was not changed.

The migration tool reported 78 pre-existing security notices, left unchanged. No deployment or production flag/VPS/Nginx changes occurred. Test guest messages/join notices intentionally remain in chat history; existing messages must not be deleted.
