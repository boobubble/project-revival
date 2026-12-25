CREATE OR REPLACE FUNCTION public.chat_guest_gateway_state(_user_id uuid,_guest_id uuid,_room_id uuid,_conversation_id uuid,_message_ids uuid[])
RETURNS TABLE(message_id uuid,recipient_count bigint,device_count bigint,read_count bigint)
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT public.chat_device_enabled() OR coalesce(cardinality(_message_ids),0)>100 THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _guest_id IS NOT NULL THEN PERFORM public.chat_guest_gateway_session(_guest_id); END IF;
 PERFORM public.chat_list_messages(_room_id,_conversation_id,_user_id,_guest_id,NULL,NULL,1);
 RETURN QUERY SELECT m.id,
 (SELECT count(DISTINCT r.guest_id) FROM public.chat_guest_gateway_receipts r WHERE r.message_id=m.id AND (m.room_id IS NOT NULL AND chat_private.guest_can_read_room(m.room_id,r.guest_id) OR m.conversation_id IS NOT NULL AND chat_private.guest_is_conversation_member(m.conversation_id,r.guest_id))) +
 (SELECT count(DISTINCT r.user_id) FROM public.chat_device_receipts r WHERE r.message_id=m.id AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=_user_id AND b.blocked_id=r.user_id) OR (b.blocked_id=_user_id AND b.blocker_id=r.user_id))),
 (SELECT count(*) FROM public.chat_guest_gateway_receipts r WHERE r.message_id=m.id AND (m.room_id IS NOT NULL AND chat_private.guest_can_read_room(m.room_id,r.guest_id) OR m.conversation_id IS NOT NULL AND chat_private.guest_is_conversation_member(m.conversation_id,r.guest_id))) +
 (SELECT count(*) FROM public.chat_device_receipts r WHERE r.message_id=m.id AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=_user_id AND b.blocked_id=r.user_id) OR (b.blocked_id=_user_id AND b.blocker_id=r.user_id))),
 (SELECT count(*) FROM public.chat_guest_conversation_members gm WHERE gm.conversation_id=m.conversation_id AND gm.guest_session_id IS DISTINCT FROM _guest_id AND gm.last_read_seq>=m.seq AND chat_private.guest_is_conversation_member(m.conversation_id,gm.guest_session_id)) +
 (SELECT count(DISTINCT rp.user_id) FROM public.chat_read_pointers rp WHERE rp.user_id IS DISTINCT FROM _user_id AND rp.room_id IS NOT DISTINCT FROM m.room_id AND rp.conversation_id IS NOT DISTINCT FROM m.conversation_id AND rp.last_read_seq>=m.seq AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=_user_id AND b.blocked_id=rp.user_id) OR (b.blocked_id=_user_id AND b.blocker_id=rp.user_id)))
 FROM public.chat_messages m WHERE m.id=ANY(_message_ids) AND m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id AND (m.sender_user_id=_user_id OR m.sender_guest_id=_guest_id);
END $$;
