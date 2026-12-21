-- PREPARED ONLY. Apply only to a separately authorized isolated target first.
-- Revision 2 (security hardening): explicit table and function privileges,
-- an activation switch that is OFF after this script, and a hardened readiness check.
-- Applying this script changes no existing table, function, policy, grant or row,
-- and activates nothing: see docs/websocket/DELIVERY_PRESENCE_MIGRATION.md.
-- Rollback: 20261221_delivery_presence_rollback.sql (destructive for the new tables only).
BEGIN;

-- Activation switch. One row, OFF by default. Only the database owner can change it:
-- no API role (anon, authenticated, service_role) may write it.
CREATE TABLE public.chat_device_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 enabled boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.chat_device_settings(id,enabled) VALUES(true,false);
REVOKE ALL ON public.chat_device_settings FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.chat_device_settings TO service_role;
ALTER TABLE public.chat_device_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_device_receipts (
 message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 device_id uuid NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(message_id,user_id,device_id)
);
-- REVOKE ALL removes every table privilege the target's default privileges may have
-- handed out, including TRUNCATE, REFERENCES, TRIGGER and (PostgreSQL 17+) MAINTAIN.
REVOKE ALL ON public.chat_device_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.chat_device_receipts TO service_role;
ALTER TABLE public.chat_device_receipts ENABLE ROW LEVEL SECURITY;
CREATE INDEX chat_device_receipts_user_idx ON public.chat_device_receipts(user_id,message_id);

CREATE TABLE public.chat_device_presence (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 device_id uuid NOT NULL, transport text NOT NULL CHECK(transport IN ('websocket','supabase')),
 room_id uuid REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,device_id)
);
REVOKE ALL ON public.chat_device_presence FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.chat_device_presence TO service_role;
ALTER TABLE public.chat_device_presence ENABLE ROW LEVEL SECURITY;
CREATE INDEX chat_device_presence_room_idx ON public.chat_device_presence(room_id,expires_at,user_id);
CREATE INDEX chat_device_presence_expiry_idx ON public.chat_device_presence(expires_at);
-- No policies on any of the three tables: with RLS enabled and no table privilege,
-- anon and authenticated have no direct access. All member access goes through the
-- bounded SECURITY DEFINER functions below, which derive the member from auth.uid().

CREATE FUNCTION public.chat_device_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.chat_device_touch() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER chat_settings_touch BEFORE UPDATE ON public.chat_device_settings FOR EACH ROW EXECUTE FUNCTION public.chat_device_touch();
CREATE TRIGGER chat_receipts_touch BEFORE UPDATE ON public.chat_device_receipts FOR EACH ROW EXECUTE FUNCTION public.chat_device_touch();
CREATE TRIGGER chat_presence_touch BEFORE UPDATE ON public.chat_device_presence FOR EACH ROW EXECUTE FUNCTION public.chat_device_touch();

CREATE FUNCTION public.chat_device_enabled()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce((SELECT s.enabled FROM public.chat_device_settings s WHERE s.id),false);
$$;
REVOKE ALL ON FUNCTION public.chat_device_enabled() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_device_enabled() TO service_role;

CREATE FUNCTION public.chat_device_received(_message_ids uuid[], _device_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE u uuid := auth.uid(); m public.chat_messages; mid uuid;
BEGIN
 IF u IS NULL OR _device_id IS NULL OR coalesce(cardinality(_message_ids),0) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF NOT public.chat_device_enabled() THEN RAISE EXCEPTION 'device_delivery_inactive'; END IF;
 FOREACH mid IN ARRAY _message_ids LOOP
  SELECT * INTO m FROM public.chat_messages WHERE id=mid;
  IF NOT FOUND OR m.sender_user_id=u OR m.deleted_at IS NOT NULL OR
    (m.room_id IS NOT NULL AND NOT chat_private.can_read_room(m.room_id,u)) OR
    (m.conversation_id IS NOT NULL AND NOT chat_private.is_conversation_member(m.conversation_id,u)) OR
    EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE
      (b.blocker_id=u AND b.blocked_id=m.sender_user_id) OR (b.blocker_id=m.sender_user_id AND b.blocked_id=u))
    THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.chat_device_receipts(message_id,user_id,device_id) VALUES(m.id,u,_device_id)
    ON CONFLICT DO NOTHING;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.chat_device_received(uuid[],uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_device_received(uuid[],uuid) TO authenticated;

CREATE FUNCTION public.chat_delivery_state(_room_id uuid, _conversation_id uuid, _message_ids uuid[])
RETURNS TABLE(message_id uuid, recipient_count bigint, device_count bigint, read_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE u uuid := auth.uid();
BEGIN
 IF u IS NULL OR (_room_id IS NULL)=(_conversation_id IS NULL) OR coalesce(cardinality(_message_ids),0)>100 THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF (_room_id IS NOT NULL AND NOT chat_private.can_read_room(_room_id,u)) OR
    (_conversation_id IS NOT NULL AND NOT chat_private.is_conversation_member(_conversation_id,u)) THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF NOT public.chat_device_enabled() THEN RAISE EXCEPTION 'device_delivery_inactive'; END IF;
 RETURN QUERY SELECT m.id,
  (SELECT count(DISTINCT r.user_id) FROM public.chat_device_receipts r WHERE r.message_id=m.id AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=u AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=u))),
  (SELECT count(*) FROM public.chat_device_receipts r WHERE r.message_id=m.id AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=u AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=u))),
  (SELECT count(DISTINCT rp.user_id) FROM public.chat_read_pointers rp WHERE rp.user_id<>u AND rp.last_read_seq>=m.seq AND rp.room_id IS NOT DISTINCT FROM m.room_id AND rp.conversation_id IS NOT DISTINCT FROM m.conversation_id AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=u AND b.blocked_id=rp.user_id) OR (b.blocker_id=rp.user_id AND b.blocked_id=u)))
 FROM public.chat_messages m WHERE m.sender_user_id=u AND m.id=ANY(_message_ids) AND m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id;
END $$;
REVOKE ALL ON FUNCTION public.chat_delivery_state(uuid,uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_delivery_state(uuid,uuid,uuid[]) TO authenticated;

CREATE FUNCTION public.chat_device_lease(_device_id uuid,_room_id uuid,_transport text,_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE u uuid := auth.uid();
BEGIN
 IF u IS NULL OR _device_id IS NULL OR _transport NOT IN ('websocket','supabase') THEN RAISE EXCEPTION 'forbidden'; END IF;
 -- Releasing a lease is always allowed, so nothing lingers after the switch is turned off.
 IF NOT _active THEN DELETE FROM public.chat_device_presence WHERE user_id=u AND device_id=_device_id; RETURN; END IF;
 -- Switch OFF: succeed without writing. Browser tabs that still run an earlier build and
 -- call this function keep working and leave no row behind.
 IF NOT public.chat_device_enabled() THEN RETURN; END IF;
 IF _room_id IS NOT NULL AND NOT chat_private.can_read_room(_room_id,u) THEN RAISE EXCEPTION 'forbidden'; END IF;
 INSERT INTO public.chat_device_presence(user_id,device_id,room_id,transport,expires_at)
 VALUES(u,_device_id,_room_id,_transport,now()+interval '90 seconds')
 ON CONFLICT(user_id,device_id) DO UPDATE SET room_id=EXCLUDED.room_id,transport=EXCLUDED.transport,expires_at=EXCLUDED.expires_at,updated_at=now();
 -- Event-driven pruning, never a cron loop.
 DELETE FROM public.chat_device_presence WHERE expires_at<now()-interval '1 day';
END $$;
REVOKE ALL ON FUNCTION public.chat_device_lease(uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_device_lease(uuid,uuid,text,boolean) TO authenticated;

CREATE FUNCTION public.chat_list_device_presence(_room_id uuid,_user_id uuid)
RETURNS TABLE(presence_key text,user_id uuid,display_name text,avatar_url text,gender text,status text,is_guest boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT (auth.role()='service_role' OR auth.uid()=_user_id) OR _user_id IS NULL OR NOT chat_private.can_read_room(_room_id,_user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
 -- Switch OFF: fail, never return an empty list. Callers treat a failure as "not available"
 -- and keep the original presence list; an empty list would hide every signed-in member.
 IF NOT public.chat_device_enabled() THEN RAISE EXCEPTION 'device_presence_inactive'; END IF;
 RETURN QUERY SELECT DISTINCT 'u:'||p.id::text,p.id,p.display_name,p.avatar_url,p.gender,'online'::text,false
 FROM public.chat_device_presence d JOIN public.profiles p ON p.id=d.user_id
 WHERE d.room_id=_room_id AND d.expires_at>now() AND NOT EXISTS(SELECT 1 FROM public.chat_user_blocks b WHERE (b.blocker_id=_user_id AND b.blocked_id=d.user_id) OR (b.blocker_id=d.user_id AND b.blocked_id=_user_id));
END $$;
REVOKE ALL ON FUNCTION public.chat_list_device_presence(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_list_device_presence(uuid,uuid) TO authenticated,service_role;

-- Readiness for the gateway: original contracts, the new objects, the hardened
-- privilege boundary and the activation switch. False while the switch is OFF.
CREATE FUNCTION public.chat_gateway_dependencies()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT to_regprocedure('public.chat_send_message(uuid,uuid,uuid,uuid,uuid,text,uuid,jsonb)') IS NOT NULL
 AND to_regprocedure('public.chat_list_messages(uuid,uuid,uuid,uuid,bigint,bigint,integer)') IS NOT NULL
 AND to_regprocedure('public.chat_mark_read(uuid,uuid,uuid,bigint)') IS NOT NULL
 AND to_regprocedure('public.chat_can_send_typing(text)') IS NOT NULL
 AND has_function_privilege('authenticated','public.chat_device_received(uuid[],uuid)','EXECUTE')
 AND has_function_privilege('authenticated','public.chat_device_lease(uuid,uuid,text,boolean)','EXECUTE')
 AND has_function_privilege('authenticated','public.chat_delivery_state(uuid,uuid,uuid[])','EXECUTE')
 AND has_table_privilege('service_role','public.chat_device_receipts','SELECT')
 AND has_table_privilege('service_role','public.chat_device_receipts','INSERT')
 AND NOT EXISTS(
  SELECT 1 FROM unnest(ARRAY['anon','authenticated']) AS r(role_name),
   unnest(ARRAY['public.chat_device_receipts','public.chat_device_presence','public.chat_device_settings']) AS t(table_name)
  WHERE has_table_privilege(r.role_name,t.table_name,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 AND NOT has_table_privilege('service_role','public.chat_device_settings','INSERT,UPDATE,DELETE,TRUNCATE')
 AND (SELECT count(*)=3 FROM pg_class WHERE oid IN ('public.chat_device_receipts'::regclass,'public.chat_device_presence'::regclass,'public.chat_device_settings'::regclass) AND relrowsecurity)
 AND public.chat_device_enabled();
$$;
REVOKE ALL ON FUNCTION public.chat_gateway_dependencies() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.chat_gateway_dependencies() TO service_role;
COMMIT;
