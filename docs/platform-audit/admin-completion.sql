-- yaarzo-platform-admin-completion
-- No seed data, no activation flags and no changes to historical records.
CREATE TABLE public.yaarzo_admin_catalog_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 section text NOT NULL CHECK(section IN ('filters','word-filters','url-filters','bots','stickers','achievements','badges','plans','rewards')),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 2 AND 100),
 value text NOT NULL DEFAULT '' CHECK(length(value)<=5000),
 enabled boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.yaarzo_admin_catalog_records FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.yaarzo_admin_catalog_records TO authenticated;
GRANT ALL ON public.yaarzo_admin_catalog_records TO service_role;
ALTER TABLE public.yaarzo_admin_catalog_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalog_admin_read ON public.yaarzo_admin_catalog_records FOR SELECT TO authenticated
 USING(public.current_user_has_role('admin'::public.app_role));
CREATE INDEX admin_catalog_section_order ON public.yaarzo_admin_catalog_records(section,updated_at DESC,id);
CREATE FUNCTION public.yaarzo_admin_catalog_touch() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
 BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_catalog_touch() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER admin_catalog_touch BEFORE UPDATE ON public.yaarzo_admin_catalog_records
 FOR EACH ROW EXECUTE FUNCTION public.yaarzo_admin_catalog_touch();
CREATE FUNCTION public.yaarzo_admin_catalog_dto(r public.yaarzo_admin_catalog_records) RETURNS jsonb
 LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',r.id,'section',r.section,'name',r.name,'value',r.value,'enabled',r.enabled,'version',r.version,'updatedAt',r.updated_at)
$$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_catalog_dto(public.yaarzo_admin_catalog_records) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.yaarzo_admin_catalog(_section text,_search text DEFAULT '',_page integer DEFAULT 0) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 DECLARE records jsonb;
 BEGIN
 IF auth.uid() IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF _page IS NULL OR _page<0 OR _page>10000 OR _search IS NULL OR length(_search)>100 THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 SELECT coalesce(jsonb_agg(public.yaarzo_admin_catalog_dto(r) ORDER BY r.updated_at DESC,r.id),'[]'::jsonb) INTO records
 FROM (SELECT * FROM public.yaarzo_admin_catalog_records WHERE section=_section
 AND (strpos(lower(name),lower(btrim(_search)))>0 OR strpos(lower(value),lower(btrim(_search)))>0)
 ORDER BY updated_at DESC,id LIMIT 31 OFFSET _page*30) r;
 RETURN jsonb_build_object('rows',CASE WHEN jsonb_array_length(records)>30 THEN records-30 ELSE records END,'hasMore',jsonb_array_length(records)>30);
 END $$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_catalog(text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_admin_catalog(text,text,integer) TO authenticated;
CREATE FUNCTION public.yaarzo_save_admin_catalog(_payload jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE actor uuid=auth.uid(); rid uuid; expected integer; request uuid; row public.yaarzo_admin_catalog_records; prior jsonb; result jsonb;
 BEGIN
 IF actor IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN('section','id','name','value','enabled','expectedVersion','requestId'))
 OR jsonb_typeof(_payload->'name') IS DISTINCT FROM 'string' OR length(btrim(_payload->>'name')) NOT BETWEEN 2 AND 100
 OR (_payload->>'name') ~* '(private.?key|service.?role|access.?token|password|secret)'
 OR jsonb_typeof(_payload->'value') IS DISTINCT FROM 'string' OR length(_payload->>'value')>5000
 OR jsonb_typeof(_payload->'enabled') IS DISTINCT FROM 'boolean' OR (_payload->>'section') IS NULL
 OR (_payload->>'section') NOT IN('filters','word-filters','url-filters','bots','stickers','achievements','badges','plans','rewards')
 OR coalesce(_payload->>'expectedVersion','') !~ '^[0-9]{1,9}$' THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 request=(_payload->>'requestId')::uuid; IF request IS NULL THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 expected=(_payload->>'expectedVersion')::integer;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-catalog:'||actor::text||':'||request::text,0));
 SELECT details INTO prior FROM public.social_audit WHERE actor_id=actor AND action='admin_catalog_save' AND details->>'requestId'=request::text LIMIT 1;
 IF prior IS NOT NULL THEN IF prior->'payload' IS DISTINCT FROM _payload THEN RAISE EXCEPTION 'idempotency_key_reused'; END IF; RETURN prior->'result'; END IF;
 rid=(_payload->>'id')::uuid;
 IF rid IS NULL THEN
 IF expected<>0 THEN RAISE EXCEPTION 'version_conflict'; END IF;
 INSERT INTO public.yaarzo_admin_catalog_records(section,name,value,enabled) VALUES(_payload->>'section',btrim(_payload->>'name'),btrim(_payload->>'value'),(_payload->>'enabled')::boolean) RETURNING * INTO row;
 ELSE
 SELECT * INTO row FROM public.yaarzo_admin_catalog_records WHERE id=rid FOR UPDATE;
 IF NOT FOUND OR row.section IS DISTINCT FROM _payload->>'section' THEN RAISE EXCEPTION 'record_missing'; END IF;
 IF row.version<>expected THEN RAISE EXCEPTION 'version_conflict'; END IF;
 prior=public.yaarzo_admin_catalog_dto(row);
 UPDATE public.yaarzo_admin_catalog_records SET name=btrim(_payload->>'name'),value=btrim(_payload->>'value'),enabled=(_payload->>'enabled')::boolean,version=version+1 WHERE id=rid RETURNING * INTO row;
 END IF;
 result=public.yaarzo_admin_catalog_dto(row);
 INSERT INTO public.social_audit(actor_id,action,target_id,details) VALUES(actor,'admin_catalog_save',row.id,jsonb_build_object('requestId',request,'payload',_payload,'previous',prior,'result',result));
 RETURN result;
 END $$;
REVOKE ALL ON FUNCTION public.yaarzo_save_admin_catalog(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_save_admin_catalog(jsonb) TO authenticated;
CREATE INDEX admin_request_audit_lookup ON public.social_audit(actor_id,action,(details->>'requestId'))
 WHERE action IN('admin_catalog_save','global_role_change');
CREATE FUNCTION public.yaarzo_set_global_role(_payload jsonb) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE actor uuid=auth.uid(); target uuid; request uuid; chosen public.app_role; op text; prior jsonb; existed boolean; result jsonb;
 BEGIN
 IF actor IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN('action','userId','role','operation','requestId'))
 OR (_payload->>'action') IS DISTINCT FROM 'role' OR coalesce(_payload->>'role','') NOT IN('admin','moderator','user')
 OR coalesce(_payload->>'operation','') NOT IN('grant','revoke') THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 target=(_payload->>'userId')::uuid; request=(_payload->>'requestId')::uuid; chosen=(_payload->>'role')::public.app_role; op=_payload->>'operation';
 IF target IS NULL OR request IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=target) THEN RAISE EXCEPTION 'profile_missing'; END IF;
 -- Serializes all role changes so two administrators cannot both remove the last admin.
 PERFORM pg_advisory_xact_lock(hashtextextended('yaarzo:global-role-change',0));
 IF NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT details INTO prior FROM public.social_audit WHERE actor_id=actor AND action='global_role_change' AND details->>'requestId'=request::text LIMIT 1;
 IF prior IS NOT NULL THEN IF prior->'payload' IS DISTINCT FROM _payload THEN RAISE EXCEPTION 'idempotency_key_reused'; END IF; RETURN prior->'result'; END IF;
 existed=EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=target AND role=chosen);
 IF op='revoke' AND chosen='admin' AND existed AND (SELECT count(*) FROM public.user_roles WHERE role='admin')<=1 THEN RAISE EXCEPTION 'last_admin_required'; END IF;
 IF op='grant' THEN INSERT INTO public.user_roles(user_id,role) VALUES(target,chosen) ON CONFLICT(user_id,role) DO NOTHING;
 ELSE DELETE FROM public.user_roles WHERE user_id=target AND role=chosen; END IF;
 result=jsonb_build_object('saved',true);
 INSERT INTO public.social_audit(actor_id,action,target_id,details) VALUES(actor,'global_role_change',target,jsonb_build_object('requestId',request,'payload',_payload,'role',chosen,'previous',existed,'current',op='grant','result',result));
 RETURN result;
 END $$;
REVOKE ALL ON FUNCTION public.yaarzo_set_global_role(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_set_global_role(jsonb) TO authenticated;
CREATE FUNCTION public.yaarzo_admin_overview() RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 DECLARE stats jsonb; total bigint; online_members bigint; online_guests bigint;
 BEGIN
 IF auth.uid() IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT count(*) INTO total FROM public.profiles;
 SELECT count(DISTINCT user_id) INTO online_members FROM (
 SELECT user_id FROM public.chat_user_presence WHERE user_id IS NOT NULL AND status='online' AND last_seen_at>now()-interval '60 seconds'
 UNION SELECT user_id FROM public.chat_device_presence WHERE expires_at>now() AND EXISTS(SELECT 1 FROM public.chat_device_settings WHERE enabled)
 ) online;
 SELECT count(DISTINCT p.guest_session_id) INTO online_guests FROM public.chat_user_presence p JOIN public.chat_guest_sessions g ON g.id=p.guest_session_id
 WHERE p.status='online' AND p.last_seen_at>now()-interval '60 seconds' AND g.revoked_at IS NULL AND g.expires_at>now();
 stats=jsonb_build_object('users',total,'online_registered_users',online_members,'offline_registered_users',greatest(total-online_members,0),'online_guests',online_guests,
 'active_users',online_members+online_guests,
 'registrations_today',(SELECT count(*) FROM public.profiles WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),
 'registrations_30_days',(SELECT count(*) FROM public.profiles WHERE created_at>now()-interval '30 days'),
 'rooms',(SELECT count(*) FROM public.chat_rooms WHERE archived_at IS NULL),
 'room_messages',(SELECT count(*) FROM public.chat_messages WHERE room_id IS NOT NULL AND deleted_at IS NULL),
 'dm_messages',(SELECT count(*) FROM public.chat_messages WHERE conversation_id IS NOT NULL AND deleted_at IS NULL),
 'messages_today',(SELECT count(*) FROM public.chat_messages WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AND deleted_at IS NULL),
 'open_reports',(SELECT count(*) FROM public.chat_reports WHERE status='open'),
 'moderation_actions',(SELECT count(*) FROM public.chat_moderation_actions),
 'posts',(SELECT count(*) FROM public.social_entries WHERE kind='post'),
 'communities',(SELECT count(*) FROM public.social_entries WHERE kind='community'),
 'competitions',(SELECT count(*) FROM public.social_entries WHERE kind='competition'),
 'game_rooms',(SELECT count(*) FROM public.yaarzo_game_rooms),
 'xp_transactions',(SELECT count(*) FROM public.social_ledger));
 RETURN stats;
 END $$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_overview() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_admin_overview() TO authenticated;
CREATE FUNCTION public.yaarzo_admin_activity(_search text DEFAULT '',_page integer DEFAULT 0) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 DECLARE records jsonb;
 BEGIN
 IF auth.uid() IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF _page IS NULL OR _page<0 OR _page>10000 OR _search IS NULL OR length(_search)>100 THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 WITH events AS (
 SELECT id,action AS name,'Chat moderation'::text AS status,coalesce(reason,'No reason')||' · Actor '||coalesce(actor_user_id::text,'unknown') AS detail,created_at FROM public.chat_moderation_actions
 UNION ALL SELECT id,action,'Social / role / catalog',details::text||' · Actor '||actor_id::text,created_at FROM public.social_audit
 UNION ALL SELECT id,action,'System configuration',integration_identifier||' · '||array_to_string(changed_names,', ')||' · Result '||success::text||' · Actor '||administrator_id::text,created_at FROM public.system_configuration_audit
 UNION ALL SELECT id,setting,'Chat settings',coalesce(old_value::text,'null')||' → '||coalesce(new_value::text,'null')||' · Actor '||changed_by::text,changed_at FROM public.chat_settings_audit
 UNION ALL SELECT id,permission,'Messaging permission',old_allowed::text||' → '||new_allowed::text||' · '||coalesce(reason,'')||' · Actor '||admin_id::text,created_at FROM public.chat_messaging_permission_audit
 UNION ALL SELECT id,action,'Room administration',room_id::text||' · Target '||coalesce(target_user_id::text,'none')||' · Actor '||actor_id::text,created_at FROM public.yaarzo_room_audit
 ), page AS (SELECT * FROM events WHERE strpos(lower(name||' '||status||' '||detail),lower(btrim(_search)))>0 ORDER BY created_at DESC,id LIMIT 31 OFFSET _page*30)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'status',status,'detail',detail,'createdAt',created_at) ORDER BY created_at DESC,id),'[]'::jsonb) INTO records FROM page;
 RETURN jsonb_build_object('rows',CASE WHEN jsonb_array_length(records)>30 THEN records-30 ELSE records END,'hasMore',jsonb_array_length(records)>30);
 END $$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_activity(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_admin_activity(text,integer) TO authenticated;
