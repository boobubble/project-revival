-- yaarzo-lobby-lifecycle
CREATE TABLE chat_private.lobby_join_sessions (actor_key text PRIMARY KEY,room_id uuid NOT NULL REFERENCES public.chat_rooms(id) ON DELETE CASCADE,last_seen_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON chat_private.lobby_join_sessions FROM PUBLIC,anon,authenticated;
GRANT ALL ON chat_private.lobby_join_sessions TO service_role;
ALTER TABLE chat_private.lobby_join_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX lobby_join_sessions_room ON chat_private.lobby_join_sessions(room_id);
CREATE OR REPLACE FUNCTION public.chat_enforce_messaging_permission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
BEGIN
 IF NEW.kind='system' AND NEW.sender_user_id IS NULL AND NEW.sender_guest_id IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.sender_user_id IS DISTINCT FROM OLD.sender_user_id OR NEW.sender_guest_id IS DISTINCT FROM OLD.sender_guest_id OR NEW.room_id IS DISTINCT FROM OLD.room_id OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id THEN RAISE EXCEPTION 'invalid_message_identity'; END IF;
  IF NEW.deleted_at IS NOT NULL OR (NEW.body IS NOT DISTINCT FROM OLD.body AND NEW.kind IS NOT DISTINCT FROM OLD.kind) THEN RETURN NEW; END IF;
 END IF;
 PERFORM public.chat_assert_messaging_permission(CASE WHEN NEW.sender_user_id IS NOT NULL THEN 'user' ELSE 'guest' END,coalesce(NEW.sender_user_id,NEW.sender_guest_id),NEW.conversation_id IS NOT NULL);
 RETURN NEW;
END $$;
CREATE FUNCTION public.chat_lobby_join_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prior chat_private.lobby_join_sessions; room public.chat_rooms; member_name text;
BEGIN
 IF NEW.room_id IS NULL OR NEW.status<>'online' THEN RETURN NULL; END IF;
 SELECT * INTO room FROM public.chat_rooms WHERE id=NEW.room_id AND is_lobby AND archived_at IS NULL;
 IF NOT FOUND THEN DELETE FROM chat_private.lobby_join_sessions WHERE actor_key=NEW.presence_key; RETURN NULL; END IF;
 IF NEW.user_id IS NOT NULL THEN
  IF NOT chat_private.can_read_room(NEW.room_id,NEW.user_id) THEN RETURN NULL; END IF;
  SELECT coalesce(nullif(username,''),display_name) INTO member_name FROM public.profiles WHERE id=NEW.user_id;
  INSERT INTO public.chat_room_members(room_id,user_id) VALUES(NEW.room_id,NEW.user_id) ON CONFLICT DO NOTHING;
 ELSE
  IF NOT chat_private.guest_can_read_room(NEW.room_id,NEW.guest_session_id) THEN RETURN NULL; END IF;
  SELECT nickname INTO member_name FROM public.chat_guest_sessions WHERE id=NEW.guest_session_id AND revoked_at IS NULL AND expires_at>now();
 END IF;
 IF member_name IS NULL THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('lobby_join:'||NEW.presence_key,0));
 SELECT * INTO prior FROM chat_private.lobby_join_sessions WHERE actor_key=NEW.presence_key;
 IF prior.actor_key IS NULL OR prior.room_id<>NEW.room_id OR prior.last_seen_at<now()-interval '10 minutes' THEN
  INSERT INTO public.chat_messages(room_id,sender_name,client_message_id,kind,body) VALUES(NEW.room_id,'Yaarzo',gen_random_uuid(),'system',left(member_name,40)||' joined the lobby.');
 END IF;
 INSERT INTO chat_private.lobby_join_sessions(actor_key,room_id,last_seen_at) VALUES(NEW.presence_key,NEW.room_id,now()) ON CONFLICT(actor_key) DO UPDATE SET room_id=EXCLUDED.room_id,last_seen_at=EXCLUDED.last_seen_at;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.chat_lobby_join_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_lobby_join_event AFTER INSERT OR UPDATE ON public.chat_user_presence FOR EACH ROW EXECUTE FUNCTION public.chat_lobby_join_event();
CREATE FUNCTION public.chat_end_presence(_user_id uuid,_guest_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor_key text;
BEGIN
 IF (_user_id IS NULL)=(_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
 v_actor_key:=CASE WHEN _user_id IS NOT NULL THEN 'u:'||_user_id::text ELSE 'g:'||_guest_id::text END;
 PERFORM pg_advisory_xact_lock(hashtextextended('lobby_join:'||v_actor_key,0));
 DELETE FROM public.chat_user_presence WHERE presence_key=v_actor_key;
 DELETE FROM chat_private.lobby_join_sessions WHERE actor_key=v_actor_key;
END $$;
REVOKE ALL ON FUNCTION public.chat_end_presence(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_end_presence(uuid,uuid) TO service_role;
CREATE FUNCTION public.chat_offline_members(_room_id uuid,_user_id uuid,_guest_id uuid,_search text DEFAULT '',_offset integer DEFAULT 0) RETURNS TABLE(user_id uuid,display_name text,avatar_url text,gender text,username text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (_user_id IS NULL)=(_guest_id IS NULL) OR NOT ((_user_id IS NOT NULL AND chat_private.can_read_room(_room_id,_user_id)) OR (_guest_id IS NOT NULL AND chat_private.guest_can_read_room(_room_id,_guest_id))) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN QUERY SELECT p.id,p.display_name,p.avatar_url,p.gender,p.username FROM public.profiles p
 WHERE p.id IS DISTINCT FROM _user_id AND NOT chat_private.is_restricted('ban',p.id,NULL,_room_id)
 AND NOT EXISTS(SELECT 1 FROM public.chat_user_presence active WHERE active.user_id=p.id AND active.status<>'offline' AND active.last_seen_at>now()-interval '60 seconds')
 AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE b.blocker_id=_user_id AND b.blocked_id=p.id)
 AND (coalesce(_search,'')='' OR position(lower(_search) in lower(p.display_name))>0 OR position(lower(_search) in lower(coalesce(p.username,'')))>0)
 ORDER BY p.updated_at DESC,p.id LIMIT 25 OFFSET least(greatest(coalesce(_offset,0),0),10000);
END $$;
REVOKE ALL ON FUNCTION public.chat_offline_members(uuid,uuid,uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_offline_members(uuid,uuid,uuid,text,integer) TO service_role;
CREATE INDEX profiles_offline_order ON public.profiles(updated_at DESC,id);