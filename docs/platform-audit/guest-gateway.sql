-- Guest gateway extension. No activation: existing chat_device_settings gate stays unchanged.
CREATE TABLE public.chat_guest_gateway_nonces (nonce uuid PRIMARY KEY, expires_at timestamptz NOT NULL);
GRANT ALL ON public.chat_guest_gateway_nonces TO service_role;
REVOKE ALL ON public.chat_guest_gateway_nonces FROM PUBLIC,anon,authenticated;
ALTER TABLE public.chat_guest_gateway_nonces ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.chat_guest_gateway_leases (
 guest_id uuid NOT NULL REFERENCES public.chat_guest_sessions(id) ON DELETE CASCADE,
 device_id uuid NOT NULL, room_id uuid REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, PRIMARY KEY(guest_id,device_id));
GRANT ALL ON public.chat_guest_gateway_leases TO service_role;
REVOKE ALL ON public.chat_guest_gateway_leases FROM PUBLIC,anon,authenticated;
ALTER TABLE public.chat_guest_gateway_leases ENABLE ROW LEVEL SECURITY;
CREATE INDEX chat_guest_gateway_leases_room ON public.chat_guest_gateway_leases(room_id,expires_at);
CREATE TABLE public.chat_guest_gateway_receipts (
 message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
 guest_id uuid NOT NULL REFERENCES public.chat_guest_sessions(id) ON DELETE CASCADE,
 device_id uuid NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(message_id,guest_id,device_id));
GRANT ALL ON public.chat_guest_gateway_receipts TO service_role;
REVOKE ALL ON public.chat_guest_gateway_receipts FROM PUBLIC,anon,authenticated;
ALTER TABLE public.chat_guest_gateway_receipts ENABLE ROW LEVEL SECURITY;
CREATE INDEX chat_guest_gateway_receipts_guest ON public.chat_guest_gateway_receipts(guest_id);
CREATE FUNCTION public.chat_guest_gateway_session(_guest_id uuid,_nonce uuid DEFAULT NULL,_ticket_expires_at timestamptz DEFAULT NULL)
RETURNS timestamptz LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE expiry timestamptz;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT public.chat_device_enabled() THEN RAISE EXCEPTION 'guest_gateway_inactive'; END IF;
 SELECT expires_at INTO expiry FROM public.chat_guest_sessions WHERE id=_guest_id AND revoked_at IS NULL AND expires_at>now();
 IF expiry IS NULL THEN RAISE EXCEPTION 'guest_session_invalid'; END IF;
 IF _nonce IS NOT NULL THEN
  IF _ticket_expires_at IS NULL OR _ticket_expires_at<=now() OR _ticket_expires_at>now()+interval '60 seconds' THEN RAISE EXCEPTION 'guest_session_invalid'; END IF;
  DELETE FROM public.chat_guest_gateway_nonces WHERE expires_at<=now();
  INSERT INTO public.chat_guest_gateway_nonces VALUES(_nonce,_ticket_expires_at);
 END IF;
 RETURN expiry;
END $$;
CREATE FUNCTION public.chat_guest_gateway_lease(_guest_id uuid,_device_id uuid,_room_id uuid,_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF NOT _active THEN DELETE FROM public.chat_guest_gateway_leases WHERE guest_id=_guest_id AND device_id=_device_id; RETURN; END IF;
 PERFORM public.chat_guest_gateway_session(_guest_id);
 IF _device_id IS NULL OR (_room_id IS NOT NULL AND NOT chat_private.guest_can_read_room(_room_id,_guest_id)) THEN RAISE EXCEPTION 'forbidden'; END IF;
 INSERT INTO public.chat_guest_gateway_leases VALUES(_guest_id,_device_id,_room_id,now()+interval '65 seconds')
 ON CONFLICT(guest_id,device_id) DO UPDATE SET room_id=excluded.room_id,expires_at=excluded.expires_at;
END $$;
CREATE FUNCTION public.chat_guest_gateway_presence(_room_id uuid,_user_id uuid,_guest_id uuid)
RETURNS TABLE(guest_id uuid) LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT public.chat_device_enabled() THEN RAISE EXCEPTION 'forbidden'; END IF;
 PERFORM public.chat_list_messages(_room_id,NULL,_user_id,_guest_id,NULL,NULL,1);
 RETURN QUERY SELECT DISTINCT l.guest_id FROM public.chat_guest_gateway_leases l JOIN public.chat_guest_sessions g ON g.id=l.guest_id
 WHERE l.room_id=_room_id AND l.expires_at>now() AND g.expires_at>now() AND g.revoked_at IS NULL AND chat_private.guest_can_read_room(_room_id,g.id);
END $$;
CREATE FUNCTION public.chat_guest_gateway_received(_guest_id uuid,_device_id uuid,_room_id uuid,_conversation_id uuid,_message_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE m public.chat_messages; mid uuid;
BEGIN
 PERFORM public.chat_guest_gateway_session(_guest_id);
 IF _device_id IS NULL OR coalesce(cardinality(_message_ids),0) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'forbidden'; END IF;
 FOREACH mid IN ARRAY _message_ids LOOP
  SELECT * INTO m FROM public.chat_messages WHERE id=mid;
  IF NOT FOUND OR m.sender_guest_id=_guest_id OR m.room_id IS DISTINCT FROM _room_id OR m.conversation_id IS DISTINCT FROM _conversation_id THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.chat_list_messages(_room_id,_conversation_id,NULL,_guest_id,NULL,m.seq-1,1) x WHERE x.id=mid) THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.chat_guest_gateway_receipts(message_id,guest_id,device_id) VALUES(mid,_guest_id,_device_id) ON CONFLICT DO NOTHING;
 END LOOP;
END $$;
CREATE FUNCTION public.chat_guest_gateway_state(_user_id uuid,_guest_id uuid,_room_id uuid,_conversation_id uuid,_message_ids uuid[])
RETURNS TABLE(message_id uuid,recipient_count bigint,device_count bigint,read_count bigint)
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT public.chat_device_enabled() OR coalesce(cardinality(_message_ids),0)>100 THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _guest_id IS NOT NULL THEN PERFORM public.chat_guest_gateway_session(_guest_id); END IF;
 PERFORM public.chat_list_messages(_room_id,_conversation_id,_user_id,_guest_id,NULL,NULL,1);
 RETURN QUERY SELECT m.id,count(DISTINCT r.guest_id),count(r.device_id),count(DISTINCT gm.guest_session_id) FILTER(WHERE gm.last_read_seq>=m.seq)
 FROM public.chat_messages m LEFT JOIN public.chat_guest_gateway_receipts r ON r.message_id=m.id AND
 (m.room_id IS NOT NULL AND chat_private.guest_can_read_room(m.room_id,r.guest_id) OR m.conversation_id IS NOT NULL AND chat_private.guest_is_conversation_member(m.conversation_id,r.guest_id))
 LEFT JOIN public.chat_guest_conversation_members gm ON gm.conversation_id=m.conversation_id AND gm.guest_session_id=r.guest_id
 WHERE m.id=ANY(_message_ids) AND m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id
 AND (m.sender_user_id=_user_id OR m.sender_guest_id=_guest_id) GROUP BY m.id;
END $$;
REVOKE ALL ON FUNCTION public.chat_guest_gateway_session(uuid,uuid,timestamptz),public.chat_guest_gateway_lease(uuid,uuid,uuid,boolean),public.chat_guest_gateway_presence(uuid,uuid,uuid),public.chat_guest_gateway_received(uuid,uuid,uuid,uuid,uuid[]),public.chat_guest_gateway_state(uuid,uuid,uuid,uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_guest_gateway_session(uuid,uuid,timestamptz),public.chat_guest_gateway_lease(uuid,uuid,uuid,boolean),public.chat_guest_gateway_presence(uuid,uuid,uuid),public.chat_guest_gateway_received(uuid,uuid,uuid,uuid,uuid[]),public.chat_guest_gateway_state(uuid,uuid,uuid,uuid,uuid[]) TO service_role;

CREATE POLICY "No browser guest gateway access" ON public.chat_guest_gateway_nonces AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
CREATE POLICY "No browser guest gateway access" ON public.chat_guest_gateway_leases AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
CREATE POLICY "No browser guest gateway access" ON public.chat_guest_gateway_receipts AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
