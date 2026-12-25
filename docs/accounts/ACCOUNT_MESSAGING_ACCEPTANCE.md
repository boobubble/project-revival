# Account, welcome feed and messaging acceptance

## Scope and source

The supplied `message9721.txt` ends mid-sentence at “If a secure username-only registration flow requires an internal verified account identifier”. It contains the complete audit checklist and signup section, but no subsequent detailed feed, DM or sound requirements. This implementation extends the existing systems for those titles without inventing a Grupo PHP connection or a second authentication system. No app deployment occurred.

## Rule applied everywhere

A member's username must identify one account, without revealing its recovery email; successful provider authentication alone establishes a session. Welcome posts follow actual provider confirmation. Notification choices belong to that account, and initial unread history must not generate new alerts.

## Architecture audit and cross-path coverage

| Surface or contract | Read and result | Change / verification |
|---|---|---|
| Landing signup and login | Existing email account actions and guest popup | Shared email/username registration, password confirmation, live availability, generic username sign-in. Browser verified. |
| `/account` and chat profile signup/login | Existing `ProfileAccount`, same provider and guest session | Same registration and identifier login; guest joining unchanged. Browser and UI tests. |
| Assistant OAuth consent login | Existing email/password login | Same username/email login helper; OAuth authorization and admin checks unchanged. Code read and suite passes. |
| Independent installation owner signup | Separate, validated owner-bootstrap flow | Intentionally retains real email and private installation ownership. Code read; unchanged. |
| Recovery | Public `/reset-password`, provider-processed recovery event and verified user fence | Retained; unsigned browser visit cannot submit a reset. Recovery tests pass. |
| Profile identity | Existing profile table, lower-case unique index, format constraints and own-update policy | Existing case-insensitive uniqueness reused; signup metadata saves username/gender, guard validates reserved names and normalizes changed usernames. Isolated database tests. |
| Chat and social profile editors | Existing `saveChatProfile` shared by both | Shared reserved-name schema; database guard also protects direct profile updates. Existing avatar/cover uploader retained. Code read. |
| Directory and user search | Existing social-page directory contracts and profile card | Profile Message shortcut targets the existing DM action, not a new messaging system. Existing search and access rules preserved. |
| Lobby and direct messages | Existing actor resolution, `chat_open_dm`, message persistence, privacy, blocks and unread pointers | Reused. Validated recipient deep link opens existing DM; self-DM refused. Existing sender, history and ownership tests pass. |
| Welcome feed | Previously no automatic welcome rows or trigger | Existing Auth profile trigger extended; Auth confirmation trigger creates exactly one normal feed post per account. No backfill or existing rows changed. Default greeting is “Welcome [display name]! Say hello and make yourself at home in the Yaarzo community.” |
| Global unread and favicon | Existing account-scoped notification state and favicon | Sound/desktop alerts share that state; initial history, repeated counts and another account's counts do not alert. Errors never masquerade as zero unread. Tests pass. |
| Profile settings and Social Notifications settings | Existing notification categories and profile preferences | Shared opt-in sound/desktop controls, test sound, automatic account-owned saves; one-key patch preserves other choices. Tests pass. |
| Realtime and fallback refresh | Existing private per-user DM doorbell; social notifications had no row publication | One shared private DM subscription across chat/global alerts; filtered INSERT/UPDATE notification subscriptions, cleanup and reconnect refresh. Existing fallback polling retained. Multiplexer tests pass. |
| Database functions / RLS | Read live columns, constraints, policies, triggers, grants and relevant function definitions | No duplicate auth, feed, DM or notification tables. Private email RPC is service-only; signed-in preference wrappers verify `auth.uid()`. Live anonymous calls refused. |
| Edge Functions / Grupo PHP | No source references to Grupo found; no Edge Function source under `supabase/functions` | No speculative external connection and no new Edge Functions. Existing TanStack server functions used. External Grupo service availability is not verified. |

## Actual Auth setting

The public Supabase Auth settings endpoint reported `disable_signup: false`, email provider enabled, and `mailer_autoconfirm: true`. That setting was not changed. Accordingly, current email signups may receive a session immediately; if the owner later enables confirmation, the same code shows “Check your email” and the welcome post waits for confirmation. Username registration requires a real email; no synthetic email, recovery bypass or email address returned by availability/login failure.

## Data and security checks

- Both feature migrations and the one-key preference patch were applied to the existing connected database with owner authorization.
- Read-only live checks: profiles 6, existing entries 11, automatic welcome posts 0. No test account, member change, feed backfill, production flag or VPS/Nginx change.
- Anonymous direct calls to both private username RPCs and the preference RPC returned HTTP 401.
- Live catalogue: private username RPCs deny anonymous and authenticated execution; public preference wrappers are SECURITY INVOKER and deny anonymous execution.
- The migration's one new definer warning was resolved by moving the implementation into the non-exposed private schema. No new warnings remained; 78 pre-existing notices were left untouched.
- Passwords remain exclusively with Supabase Auth; private email lookup and service-role credentials never enter public responses. Successful username login returns only the session tokens needed by the existing client session.

## Verification

- Complete suite: **108 files, 783 tests passed** with two workers.
- Latest platform compilation: **build OK** after the last application edit.
- Chromium: landing username/email choice; reserved-name rejection; real availability RPC; mismatch rejection; shared account signup/login; unsigned recovery gate; phone-width form.
- Browser screenshots inspected: `/tmp/browser/account-integration/username-signup.png` and mobile form.
- Isolated database tests exercise the actual migration files: confirmation timing, unique welcome rows, duplicate/reserved usernames, transaction rollback, RPC grants, caller-only preferences and one-key preservation.

## Not verified live

An existing real member's successful username/password sign-in, real signup/confirmation delivery, audible playback on their device, signed-in settings save, and two-account DM delivery were not exercised in the live browser. User-managed Supabase cannot mint the browser-checking session. Provider and database logic are covered by isolated tests; this report does not claim live signed-in acceptance. No deployment was performed.
