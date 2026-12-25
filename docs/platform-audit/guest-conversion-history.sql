-- yaarzo-guest-conversion-history-compatibility
CREATE OR REPLACE FUNCTION chat_private.finish_guest_account_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 INSERT INTO public.chat_read_pointers AS rp(user_id,conversation_id,last_read_seq)
 SELECT NEW.user_id,conversation_id,last_read_seq FROM public.chat_guest_conversation_members WHERE guest_session_id=NEW.guest_session_id
 ON CONFLICT(user_id,conversation_id) WHERE conversation_id IS NOT NULL DO UPDATE SET last_read_seq=greatest(rp.last_read_seq,EXCLUDED.last_read_seq),read_at=now();
 INSERT INTO public.chat_guest_claims(guest_session_id,user_id,conversations_moved)
 SELECT NEW.guest_session_id,NEW.user_id,count(*)::integer FROM public.chat_guest_conversation_members WHERE guest_session_id=NEW.guest_session_id
 ON CONFLICT(guest_session_id) DO NOTHING;
 PERFORM public.dashboard_claim_guest_visibility(NEW.user_id,NEW.guest_session_id);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION chat_private.finish_guest_account_link() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guest_account_link_history AFTER INSERT ON chat_private.guest_account_links FOR EACH ROW EXECUTE FUNCTION chat_private.finish_guest_account_link();
CREATE OR REPLACE FUNCTION public.chat_claim_guest_session(_user_id uuid,_guest_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE token text; result jsonb;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT token_hash INTO token FROM public.chat_guest_sessions WHERE id=_guest_id;
 IF token IS NULL THEN RETURN 0; END IF;
 result:=public.chat_convert_guest_account(token,_user_id);
 RETURN coalesce((result->>'conversations')::integer,0);
END $$;
REVOKE ALL ON FUNCTION public.chat_claim_guest_session(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_claim_guest_session(uuid,uuid) TO service_role;
