import { rpc, supabaseAdmin, fail, type Actor } from "./chat.server";

// Broadcast IDs are hints, never permission. Recheck V5 access and current
// blocks before reading a narrowly scoped batch with the privileged client.
export async function readMessageUpdates(
  actor: Actor,
  target: { roomId: string | null; conversationId: string | null },
  ids: string[],
) {
  if (actor.kind === "none") return fail("not_signed_in");
  const access = await rpc("chat_list_messages", {
    _room_id: target.roomId,
    _conversation_id: target.conversationId,
    _user_id: actor.userId,
    _guest_id: actor.guestId,
    _limit: 1,
  });
  if (!access.ok) return access;
  const blocked = new Set<string>();
  if (actor.userId) {
    const result = await supabaseAdmin
      .from("chat_user_blocks")
      .select("blocked_id")
      .eq("blocker_id", actor.userId);
    if (result.error) return fail("forbidden");
    for (const row of result.data ?? []) blocked.add(row.blocked_id);
  }
  let query = supabaseAdmin
    .from("chat_messages")
    .select(
      "id,seq,sender_user_id,sender_guest_id,sender_name,sender_avatar_url,body,kind,reply_to_id,created_at,edited_at,deleted_at,client_message_id",
    )
    .in("id", ids);
  query = target.roomId
    ? query.eq("room_id", target.roomId).is("conversation_id", null)
    : query.eq("conversation_id", target.conversationId ?? "").is("room_id", null);
  const result = await query.order("seq");
  if (result.error) return fail(result.error.message);
  return {
    ok: true as const,
    data: (result.data ?? []).filter(
      (row) => !row.sender_user_id || !blocked.has(row.sender_user_id),
    ),
  };
}
