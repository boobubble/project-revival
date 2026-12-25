-- yaarzo-guest-account-conversion
-- Guest bearer proof and a verified account are both required. No message is
-- deleted or reassigned; only the proven guest's membership moves to the account.
CREATE TABLE chat_private.guest_account_links (
  guest_session_id uuid PRIMARY KEY REFERENCES public.chat_guest_sessions(id),
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  linked_at timestamptz NOT NULL DEFAULT now(),
  previous_lobby_allowed boolean NOT NULL,
  previous_dm_allowed boolean NOT NULL
);
CREATE INDEX guest_account_links_user_idx ON chat_private.guest_account_links(user_id);
REVOKE ALL ON chat_private.guest_account_links FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON chat_private.guest_account_links TO service_role;
ALTER TABLE chat_private.guest_account_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY guest_account_links_service ON chat_private.guest_account_links FOR ALL TO service_role USING(true) WITH CHECK(true);

CREATE OR REPLACE FUNCTION public.chat_convert_guest_account(_token_hash text,_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE g public.chat_guest_sessions; linked uuid; l boolean; d boolean; count_moved integer;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _token_hash IS NULL OR _token_hash !~ '^[a-f0-9]{64}$' OR _user_id IS NULL THEN RAISE EXCEPTION 'invalid_identity'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL)
    OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user_id) THEN RAISE EXCEPTION 'confirmed_account_required'; END IF;
 SELECT * INTO g FROM public.chat_guest_sessions WHERE token_hash=_token_hash FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('linked',false); END IF;
 SELECT user_id INTO linked FROM chat_private.guest_account_links WHERE guest_session_id=g.id;
 IF linked IS NOT NULL THEN
   IF linked<>_user_id THEN RAISE EXCEPTION 'guest_already_linked'; END IF;
   RETURN jsonb_build_object('linked',true,'conversations',0);
 END IF;
 IF g.revoked_at IS NOT NULL OR g.expires_at<=now() THEN RETURN jsonb_build_object('linked',false); END IF;
 IF EXISTS(SELECT 1 FROM public.chat_restrictions WHERE guest_session_id=g.id AND revoked_at IS NULL
   AND (expires_at IS NULL OR expires_at>now())) THEN RAISE EXCEPTION 'restricted_guest'; END IF;
 -- Serialize with both sender permission changes; carry restrictions, never loosen them.
 PERFORM pg_advisory_xact_lock(hashtextextended('chat-messaging:guest:'||g.id::text,0));
 PERFORM pg_advisory_xact_lock(hashtextextended('chat-messaging:user:'||_user_id::text,0));
 SELECT coalesce(lobby_allowed,true),coalesce(dm_allowed,true) INTO l,d
 FROM public.chat_messaging_permissions WHERE target_type='guest' AND target_id=g.id;
 l:=coalesce(l,true); d:=coalesce(d,true);
 INSERT INTO public.chat_messaging_permissions(target_type,target_id,lobby_allowed,dm_allowed,reason)
 VALUES('user',_user_id,l,d,'Guest account conversion: existing restrictions retained')
 ON CONFLICT(target_type,target_id) DO UPDATE SET
 lobby_allowed=chat_messaging_permissions.lobby_allowed AND EXCLUDED.lobby_allowed,
 dm_allowed=chat_messaging_permissions.dm_allowed AND EXCLUDED.dm_allowed,
 version=chat_messaging_permissions.version+1;
 INSERT INTO public.chat_conversation_members(conversation_id,user_id,joined_at,hidden_at)
 SELECT conversation_id,_user_id,joined_at,hidden_at FROM public.chat_guest_conversation_members
 WHERE guest_session_id=g.id ON CONFLICT(conversation_id,user_id) DO NOTHING;
 GET DIAGNOSTICS count_moved=ROW_COUNT;
 INSERT INTO chat_private.guest_account_links(guest_session_id,user_id,previous_lobby_allowed,previous_dm_allowed)
 VALUES(g.id,_user_id,l,d);
 DELETE FROM public.chat_guest_conversation_members WHERE guest_session_id=g.id;
 UPDATE public.chat_guest_sessions SET revoked_at=now() WHERE id=g.id;
 DELETE FROM public.chat_user_presence WHERE guest_session_id=g.id;
 RETURN jsonb_build_object('linked',true,'conversations',count_moved);
END $$;
REVOKE ALL ON FUNCTION public.chat_convert_guest_account(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_convert_guest_account(text,uuid) TO service_role;