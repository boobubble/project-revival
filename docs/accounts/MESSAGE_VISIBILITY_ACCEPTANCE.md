# Message visibility acceptance — 25 December 2026

## Scope and confirmed cause

The default chat theme forced the composer textarea to `#f3f4fa`, including in light appearance. The light composer separately changed its background to white. Browser measurements and a screenshot reproduced near-white typing and caret on white; the text-fill property inherited the same near-white foreground. This was a color-cascade conflict, not a selection-highlight problem.

The final scoped composer rules use appearance-specific existing ink tokens, explicit current-color text fill and caret, full text opacity, and separate placeholder ink. Existing backgrounds and layout remain unchanged.

## Own-message investigation

A separate missing-own-message failure could not be reproduced in the current source. The send handler already inserts an optimistic row synchronously, uses the verified current guest/account identity, reconciles the authoritative response by stable client identity, and does not filter out the sender. Guest messages appeared immediately, right-aligned, and persisted after reload, before and after the CSS change. No unsupported message-flow rewrite was made. Registered-user behavior remains unverified; no member session could be minted for this user-managed Supabase project.

## Additional nickname requirement

The attachment's final sentence requests editable member nicknames of 2–40 characters. The existing account-owned profile save remains intact and now shares trimmed 2–40-character validation between the profile form and its server input. Separate reserved/unique login usernames remain unchanged (3–20 characters), and signup was not modified. Tests cover both nickname boundaries and rejection outside them. Live registered nickname save was not available for verification.

## Actual checks

Python Playwright at localhost:8080:
- Reproduced light composer pale text, confirmed dark composer was readable.
- Typed `Hello Yaarzo` without selection; captured light and dark textarea screenshots.
- Long text, selection, deletion, clipboard paste and focused/unfocused ink checks.
- Measured foreground/background contrast: light 13.35:1, dark 16.01:1.
- Two independent real guest contexts; desktop 1280×1800, mobile 390×844 and current preview 770×585.
- Sent from an older-history scroll position; own message visible in viewport and right-aligned.
- Second participant received exactly one copy, marked as another sender.
- Reload preserved exactly one visible copy on both layouts.
- Guest sessions ended through the existing interface after the checks.

Screenshots were inspected directly. The verification messages remain in chat history; no messages or users were deleted. No schema, RLS, signup, offline roster, join notification, production flag or deployment was changed.

## Files

- `src/components/chat/chatroom-themes.css`: composer foreground/text-fill/caret/placeholder rules.
- `src/components/chat/chat-tools.tsx`: existing member nickname edit validation.
- `src/lib/chat/chat.functions.ts`: nickname input validation for existing caller-checked save.
- `src/lib/chat/nickname.ts`: shared nickname schema.
- `src/test/chat-nickname.test.ts`: four boundary checks.

## Limits

Registered sends, reactions, replies and profile saves were not exercised in a live member session. Existing automated regression tests cover their code paths but are not a replacement for that session. The attachment's missing-own-message report has not been reproduced for a registered member, so that reported issue is not claimed resolved.

Full automated suite: 112 files / 811 tests passed, including four nickname boundary checks.

The quoted `src/main.tsx` path is absent from this TanStack Start project. The current actual compilation check passed after the edits.
