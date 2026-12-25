# DM close and message retention acceptance

## Scope and result

The attachment requests two feature changes, not a change to `src/App.tsx` (which does not exist in this TanStack project). No automatic deployment, VPS changes, conversation deletion, archival or history truncation was performed.

DM headers now show a compact **Close chat** X. Desktop and mobile use their existing separate headers. Closing restores the remembered lobby and member-list state, or returns a directory-origin DM to its allowlisted social section. Unknown/direct DM entry falls back to the existing lobby, never the homepage. Switching among DMs retains the original return context; identity revisions clear it. Directory entry now waits for initial lobby selection so that selection cannot invalidate the DM opening request.

Self-delete is removed from ordinary registered/guest message menus. Editing, replies, reactions, reporting and the existing authorized moderation dialog remain. Closing does not call archive, delete, block, leave, presence cleanup or logout; existing target-based read behavior remains unchanged.

## Backend enforcement

Applied migration marker: `yaarzo-disable-self-message-deletion`.

- `chat_delete_message(uuid,uuid,uuid)` unconditionally raises `message_deletion_disabled` with permission-denied SQLSTATE, including service-mediated requests and forged sender arguments. Existing records are untouched.
- The RPC remains callable only by the trusted service role; visitor/member execution is denied.
- Visitor/member direct UPDATE/DELETE table rights are revoked. Existing RLS remains enabled, with no browser write policies. Editing continues through the existing checked RPC.
- The old app `deleteChatMessage` endpoint resolves the actual actor and returns a clear denial without executing a database write.
- Socket `room.message.delete` fails before lookup, persistence or fanout. Existing edit behavior is unchanged.
- The existing `chat_moderate` function and its authorization/rank checks are unchanged. Its deletion and audit path passes isolated database tests; no moderation was performed on live records.
- The independent installer carries the same rejecting function and its checksum has been updated. Existing unrelated installer limitations remain unchanged.

## Checks performed

- Full app suite after final application changes: 118 files / 857 tests passed.
- Gateway suite: 35 tests passed, including real local sockets for both member identities, room/DM self-delete rejection and unchanged history.
- Isolated PostgreSQL tests load real packaged functions and the actual migration: anonymous/authenticated direct DELETE, soft-delete UPDATE, body removal, forged identity RPC, regular/guest service-mediated deletion rejection; authorized administrator moderation and audit preserved.
- Message-menu tests: registered and guest own messages expose Reply/Edit but no Delete; registered reaction remains functional, reporting preserved, moderation absent unless previously authorized.
- Live database catalog: anon/authenticated cannot execute deletion or moderation RPCs and cannot directly UPDATE/DELETE messages. Only service role has privileged access.
- Live HTTP: anonymous RPC/direct DELETE/PATCH rejected; service-mediated registered, guest and forged-admin deletion RPCs return 403 `message_deletion_disabled`.
- A real guest joined, sent a message, saw no delete menu item, replied, reloaded with the message intact and ended the guest session. A subsequent deletion attempt against that exact saved guest message was rejected; its body, timestamp, reply pointer and sender remained identical.
- Browser-only network fixtures (not live authenticated accounts): 1280×1800, 390×844 and 770×585 passed lobby close/reopen with original history, member-list return, directory-to-DM return to Find Friends and no deletion/leave/logout requests. Screenshots reviewed for desktop/mobile placement.
- Latest platform compilation: build OK.

## Changed files

- `src/components/chat/yaarzo-screen.tsx`: close controls and original-context restoration; directory-entry stabilization.
- `src/hooks/use-dm-return-context.ts`: account-scoped return context.
- `src/components/social/workspace.tsx`, `src/routes/chatroom.tsx`: allowlisted originating directory section.
- `src/components/chat/chat-tools.tsx`: remove self-delete option and dialog path, retain other actions.
- `src/lib/chat/chat.functions.ts`: reject old self-delete endpoint.
- `services/chat-gateway/server-secure.js`: reject socket self-delete.
- Generated migration under `supabase/migrations`: rejecting RPC and revoked direct table writes.
- `src/lib/system/installation-package/0002_functions.sql`, `manifest.json`: installer function/checksum.
- `src/test/dm-return-context.test.tsx`, `message-retention-database.test.ts`, `message-retention-ui.test.tsx`, `chat-send-ack.test.ts`, gateway `server.test.js`: behavior/enforcement regressions.
- `roadmap.md`: current acceptance status.

## Limits

Lovable cannot mint sessions for this user-managed Supabase project. Real registered User A/B DM sending, closing/reopening and live administrator moderation were therefore not claimed as browser-verified. Fixtures verify the actual interface, while real local sockets, isolated PostgreSQL tests, live RPC denial, catalog privileges and real guest persistence verify their stated boundaries separately. The hosted gateway was not redeployed; its old deletion requests are nevertheless blocked by the live rejecting database RPC. The migration reported 78 pre-existing security notices, left unchanged.
