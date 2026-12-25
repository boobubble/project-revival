# Unified signup, editable username and logout acceptance

## Delivered

- Landing modal, `/account?mode=signup`, and existing consent registration reuse one form: required Username and Email Address, optional Gender and Profile Picture, and one Create Account button. Method selectors, duplicate display name, passwords and social signup buttons are removed. Back to Login remains in the existing parent screens.
- Signup requests Supabase Auth passwordless email verification using real email addresses and server-validated metadata. The form offers code verification when the configured email contains a code; the existing email link works without changing templates. Existing password login/reset remain, with email-link login added for returning passwordless members. Resends do not reserve another username.
- Signup, username login and both profile editors share trimmed, lowercase, reserved-protected 2–40-character letters/numbers/underscore validation. Existing case-insensitive unique indexes arbitrate concurrent writes. Own-name availability checks disclose only a boolean and do not expose recovery emails.
- Profile editors show the current username, Edit Username, availability and save feedback. A username change retains the stable account ID and updates its current display name and online profile details. Authorized chat reads resolve current sender names/avatars from profiles without rewriting saved messages. Friends, conversations, roster and search retain their existing profile relationships. Visible feed/comment authors resolve through current profiles subject to existing visibility rules; anonymous confessions stay anonymous. Historical notification text and author snapshots without a readable current profile remain unchanged rather than being globally replaced.
- Optional signup PNG/JPEG/WebP pictures (maximum 3 MB) preview locally. File size and signature are checked server-side. Pictures are staged in the existing private `chat-attachments` bucket with an email-bound HMAC proof, and copied to the existing public `profile-assets` bucket only after verified-owner authentication. Completion also works after opening the email link/reloading. Successful completion removes staging data; failed email requests remove their stage. Unverified staged pictures remain private pending verification; no scheduled retention job was added. Existing later profile-image editing remains. Image removal now refuses another person's object path.
- Member logout already canceled/cleared private queries, stopped subscriptions and cleaned presence before replacing history with `/`; this implementation is preserved and its tests pass. Guest logout remains in the public lobby, with signup accessible afterward.

## Database and settings

Two versioned migrations update the existing username constraint/guard and synchronize profile details into existing presence. No profiles, relationships, conversations or messages are deleted or backfilled. Six existing profiles remain; profile RLS is enabled and both unique username indexes remain. The private staging bucket is confirmed private, with no browser policy granting access to it. The finalizer verifies the authenticated caller and email-bound proof, not a client-provided account ID.

The current hosted settings permit email signup; email auto-confirm is ON and remains unchanged. Passwordless signup still establishes no session until the email link/code is redeemed. No provider, template, infrastructure or deployment setting was changed. The migrations reported 78 pre-existing security notices; none was introduced and they were not changed.

## Checks completed

- Full regression suite: **115 files, 844 tests passed**.
- Latest platform compilation: **build OK**.
- `bun run build`: **passed**, including client, server and worker output.
- Eight real-browser checks at 1280×1800, 390×844 and the current 770×585 preview size: one signup form, field selection, no passwords/method selectors, one-character rejection, two-/40-character availability, real case-insensitive duplicate rejection, reserved-name rejection, image preview, login navigation, email-link login visibility, modal reuse, and real guest entry/exit followed by signup access.
- Isolated database tests use the actual migrations for validation boundaries, case-insensitive uniqueness, profile/presence rename, stable IDs, preserved feed history and owner-only writes.
- Server tests cover real-email OTP request shape, no fabricated sessions, private staging, forged/cross-email proof rejection, verified-owner finalization, public-bucket refusal, failed-request cleanup and cross-owner image deletion refusal.
- Current-name message tests preserve bodies, IDs and guest/system snapshots, and enforce target authorization before enrichment. Existing logout tests cover query cleanup order, homepage history replacement, failed logout and unchanged guest exit.

## Not verified live

This user-managed Supabase project cannot mint a sandbox member session. No verification email was sent to an invented recipient, and no account was created for the browser check. Real email delivery/redemption, verified image finalization, registered username changes across two members, registered logout/back navigation and subsequent member login require a real member session and inbox. Their implementation is covered by the tests above, not claimed as live end-to-end acceptance.

The supplied attachment ends at “Do not”. No signup screenshot accompanied this upload; the existing dark-purple modal and Yaarzo logo were retained. The quoted `src/pages/NotFound.tsx` path is absent from this TanStack project. Nothing was automatically published or deployed.
