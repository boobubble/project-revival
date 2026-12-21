CREATE OR REPLACE FUNCTION chat_private.can_read_message(_message_id uuid, _user_id uuid, _guest_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.id = _message_id AND (
      (m.room_id IS NOT NULL AND _user_id IS NOT NULL AND chat_private.can_read_room(m.room_id, _user_id))
      OR (m.room_id IS NOT NULL AND _guest_id IS NOT NULL AND chat_private.guest_can_read_room(m.room_id, _guest_id))
      OR (m.conversation_id IS NOT NULL AND chat_private.is_conversation_member(m.conversation_id, _user_id))
      OR (m.conversation_id IS NOT NULL AND chat_private.guest_is_conversation_member(m.conversation_id, _guest_id))))
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."can_read_message"(_message_id uuid, _user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.can_read_room(_room_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT _user_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.chat_rooms r
      WHERE r.id = _room_id AND r.archived_at IS NULL
        AND (r.visibility = 'public'
          OR EXISTS (SELECT 1 FROM public.chat_room_members m
                     WHERE m.room_id = r.id AND m.user_id = _user_id)))
    AND NOT chat_private.is_restricted('ban', _user_id, NULL, _room_id)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."can_read_room"(_room_id uuid, _user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.cfg_bool(_v jsonb, _key text)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF _v IS NULL OR jsonb_typeof(_v) <> 'boolean' THEN RAISE EXCEPTION 'invalid_setting:%', _key; END IF;
  RETURN (_v #>> '{}')::boolean;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."cfg_bool"(_v jsonb, _key text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.cfg_int(_v jsonb, _key text, _min integer, _max integer)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF _v IS NULL OR jsonb_typeof(_v) <> 'number' OR (_v #>> '{}')::numeric <> trunc((_v #>> '{}')::numeric)
     OR (_v #>> '{}')::numeric NOT BETWEEN _min AND _max THEN
    RAISE EXCEPTION 'invalid_setting:%', _key;
  END IF;
  RETURN (_v #>> '{}')::int;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."cfg_int"(_v jsonb, _key text, _min integer, _max integer) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.cfg_text(_v jsonb, _key text, _allowed text[])
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF _v IS NULL OR jsonb_typeof(_v) <> 'string' OR NOT ((_v #>> '{}') = ANY (_allowed)) THEN
    RAISE EXCEPTION 'invalid_setting:%', _key;
  END IF;
  RETURN _v #>> '{}';
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."cfg_text"(_v jsonb, _key text, _allowed text[]) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.dm_block_reason(_conversation_id uuid, _sender uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN chat_private.dm_block_reason(_conversation_id, _sender, NULL::uuid);
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."dm_block_reason"(_conversation_id uuid, _sender uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.dm_block_reason(_conversation_id uuid, _user_id uuid, _guest_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _other_user uuid; _other_guest uuid;
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RETURN 'not_participant'; END IF;
  IF _user_id IS NOT NULL THEN
    IF NOT chat_private.is_conversation_member(_conversation_id, _user_id) THEN RETURN 'not_participant'; END IF;
  ELSIF NOT chat_private.guest_is_conversation_member(_conversation_id, _guest_id) THEN
    RETURN 'not_participant';
  END IF;
  SELECT cm.user_id INTO _other_user FROM public.chat_conversation_members cm
  WHERE cm.conversation_id = _conversation_id AND cm.user_id IS DISTINCT FROM _user_id LIMIT 1;
  IF _other_user IS NULL THEN
    SELECT gm.guest_session_id INTO _other_guest FROM public.chat_guest_conversation_members gm
    WHERE gm.conversation_id = _conversation_id AND gm.guest_session_id IS DISTINCT FROM _guest_id LIMIT 1;
  END IF;
  IF _other_user IS NULL AND _other_guest IS NULL THEN RETURN 'unavailable'; END IF;
  IF (_guest_id IS NOT NULL OR _other_guest IS NOT NULL)
     AND NOT (chat_private.settings()).guest_access_enabled THEN
    RETURN 'unavailable';
  END IF;
  IF _other_guest IS NOT NULL AND NOT chat_private.guest_is_valid(_other_guest) THEN RETURN 'guest_left'; END IF;
  IF _user_id IS NOT NULL AND _other_user IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.chat_user_blocks WHERE blocker_id = _user_id AND blocked_id = _other_user) THEN
      RETURN 'you_blocked';
    END IF;
    IF EXISTS (SELECT 1 FROM public.chat_user_blocks WHERE blocker_id = _other_user AND blocked_id = _user_id) THEN
      RETURN 'unavailable';
    END IF;
  ELSE
    IF EXISTS (SELECT 1 FROM public.chat_dm_blocks b
               WHERE b.blocker_user_id IS NOT DISTINCT FROM _user_id AND b.blocker_guest_id IS NOT DISTINCT FROM _guest_id
                 AND b.blocked_user_id IS NOT DISTINCT FROM _other_user AND b.blocked_guest_id IS NOT DISTINCT FROM _other_guest) THEN
      RETURN 'you_blocked';
    END IF;
    IF EXISTS (SELECT 1 FROM public.chat_dm_blocks b
               WHERE b.blocker_user_id IS NOT DISTINCT FROM _other_user AND b.blocker_guest_id IS NOT DISTINCT FROM _other_guest
                 AND b.blocked_user_id IS NOT DISTINCT FROM _user_id AND b.blocked_guest_id IS NOT DISTINCT FROM _guest_id) THEN
      RETURN 'unavailable';
    END IF;
  END IF;
  IF _user_id IS NOT NULL AND chat_private.dm_privacy(_user_id) = 'nobody' THEN RETURN 'dms_closed_by_you'; END IF;
  IF _other_user IS NOT NULL AND chat_private.dm_privacy(_other_user) = 'nobody' THEN RETURN 'dms_closed'; END IF;
  IF chat_private.is_restricted('ban', _user_id, _guest_id, NULL)
     OR chat_private.is_restricted('mute', _user_id, _guest_id, NULL) THEN
    RETURN 'restricted';
  END IF;
  RETURN NULL;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."dm_block_reason"(_conversation_id uuid, _user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.dm_privacy(_user_id uuid)
 RETURNS chat_dm_privacy
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce((SELECT dm_privacy FROM public.chat_user_settings WHERE user_id = _user_id),
                  (chat_private.settings()).dm_default_privacy)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."dm_privacy"(_user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.guest_can_read_room(_room_id uuid, _guest_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.guest_is_valid(_guest_id)
    AND chat_private.room_open_to_guests(_room_id)
    AND NOT chat_private.is_restricted('ban', NULL, _guest_id, _room_id)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."guest_can_read_room"(_room_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.guest_is_conversation_member(_conversation_id uuid, _guest_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT _guest_id IS NOT NULL AND chat_private.guest_is_valid(_guest_id) AND EXISTS (
    SELECT 1 FROM public.chat_guest_conversation_members
    WHERE conversation_id = _conversation_id AND guest_session_id = _guest_id)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."guest_is_conversation_member"(_conversation_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.guest_is_valid(_guest_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.chat_guest_sessions
                 WHERE id = _guest_id AND revoked_at IS NULL AND expires_at > now())
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."guest_is_valid"(_guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."has_role"(_user_id uuid, _role app_role) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.hit_rate_limit(_key text, _action text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _hits int; _rule record; _max int; _window interval;
BEGIN
  _rule := chat_private.rate_rule(_action);
  _max := _rule.max_count;
  _window := make_interval(secs => _rule.window_seconds);
  INSERT INTO public.chat_rate_buckets AS b (bucket_key, window_start, hits)
  VALUES (_key, now(), 1)
  ON CONFLICT (bucket_key) DO UPDATE SET
    hits         = CASE WHEN b.window_start <= now() - _window THEN 1 ELSE b.hits + 1 END,
    window_start = CASE WHEN b.window_start <= now() - _window THEN now() ELSE b.window_start END
  RETURNING hits INTO _hits;
  IF _hits > _max THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."hit_rate_limit"(_key text, _action text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.is_conversation_member(_conversation_id uuid, _user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT _user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.chat_conversation_members
    WHERE conversation_id = _conversation_id AND user_id = _user_id)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."is_conversation_member"(_conversation_id uuid, _user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.is_restricted(_kind chat_restriction, _user_id uuid, _guest_id uuid, _room_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_restrictions r
    WHERE r.kind = _kind
      AND r.revoked_at IS NULL
      AND (r.expires_at IS NULL OR r.expires_at > now())
      AND (r.room_id IS NULL OR r.room_id = _room_id)
      AND ((_user_id IS NOT NULL AND r.user_id = _user_id)
        OR (_guest_id IS NOT NULL AND r.guest_session_id = _guest_id))
  )
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."is_restricted"(_kind chat_restriction, _user_id uuid, _guest_id uuid, _room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.is_staff(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = _user_id AND role IN ('admin', 'moderator'))
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."is_staff"(_user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.mod_rank(_user_id uuid, _room_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN _user_id IS NULL THEN 0
    WHEN chat_private.has_role(_user_id, 'admin') THEN 40
    WHEN chat_private.has_role(_user_id, 'moderator') THEN 30
    WHEN _room_id IS NOT NULL AND chat_private.room_role(_room_id, _user_id) = 'owner' THEN 20
    WHEN _room_id IS NOT NULL AND chat_private.room_role(_room_id, _user_id) = 'moderator' THEN 10
    ELSE 0 END
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."mod_rank"(_user_id uuid, _room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.rate_rule(_action text, OUT max_count integer, OUT window_seconds integer)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  SELECT r.max_count, r.window_seconds INTO max_count, window_seconds
  FROM public.chat_rate_limit_settings r WHERE r.action = _action;
  IF max_count IS NULL OR max_count NOT BETWEEN 1 AND 10000
     OR window_seconds IS NULL OR window_seconds NOT BETWEEN 1 AND 86400 THEN
    SELECT d.m, d.w INTO max_count, window_seconds
    FROM (VALUES ('message', 5, 10), ('guest_session_ip', 5, 3600), ('room_create', 5, 3600),
                 ('private_room_join', 5, 60), ('dm_create', 20, 3600), ('report', 10, 3600),
                 ('reaction', 30, 60)) AS d(a, m, w)
    WHERE d.a = _action;
  END IF;
  IF max_count IS NULL THEN RAISE EXCEPTION 'unknown_rate_limit_action'; END IF;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."rate_rule"(_action text, OUT max_count integer, OUT window_seconds integer) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.require_admin()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT chat_private.has_role(_uid, 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN _uid;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."require_admin"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.room_open_to_guests(_room_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT (chat_private.settings()).guest_access_enabled
    AND EXISTS (SELECT 1 FROM public.chat_rooms r
                WHERE r.id = _room_id AND r.archived_at IS NULL
                  AND r.visibility = 'public' AND r.allow_guests)
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."room_open_to_guests"(_room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.room_role(_room_id uuid, _user_id uuid)
 RETURNS chat_room_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT role FROM public.chat_room_members WHERE room_id = _room_id AND user_id = _user_id
$function$
;

REVOKE ALL ON FUNCTION "chat_private"."room_role"(_room_id uuid, _user_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_private.settings()
 RETURNS chat_settings
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _s public.chat_settings;
BEGIN
  SELECT * INTO _s FROM public.chat_settings WHERE id;
  IF FOUND THEN RETURN _s; END IF;
  _s.id := true; _s.guest_session_hours := 24; _s.kick_minutes := 10;
  _s.message_edit_mode := 'anytime'; _s.message_edit_window_minutes := 15;
  _s.guest_access_enabled := true; _s.new_public_rooms_allow_guests := true;
  _s.dm_allow_nobody_option := true; _s.dm_default_privacy := 'everyone';
  _s.private_room_creation := 'registered'; _s.private_room_join := 'password_or_invite';
  RETURN _s;
END $function$
;

REVOKE ALL ON FUNCTION "chat_private"."settings"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.auth_login_attempt(_name_key text, _ip_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _hits int; _ok boolean := true; _k text; _max int;
BEGIN
  FOR _k, _max IN SELECT * FROM (VALUES ('login:u:' || _name_key, 8), ('login:ip:' || _ip_key, 40)) v(k, m)
                  WHERE v.k IS NOT NULL LOOP
    INSERT INTO public.chat_rate_buckets AS b (bucket_key, window_start, hits)
    VALUES (_k, now(), 1)
    ON CONFLICT (bucket_key) DO UPDATE SET
      hits         = CASE WHEN b.window_start <= now() - interval '15 minutes' THEN 1 ELSE b.hits + 1 END,
      window_start = CASE WHEN b.window_start <= now() - interval '15 minutes' THEN now() ELSE b.window_start END
    RETURNING hits INTO _hits;
    IF _hits > _max THEN _ok := false; END IF;
  END LOOP;
  RETURN _ok;
END $function$
;

REVOKE ALL ON FUNCTION "public"."auth_login_attempt"(_name_key text, _ip_key text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."auth_login_attempt"(_name_key text, _ip_key text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_add_room_member(_actor uuid, _room_id uuid, _user_id uuid, _role chat_room_role DEFAULT 'member'::chat_room_role)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _rank int := chat_private.mod_rank(_actor, _room_id);
BEGIN
  IF _role = 'owner' THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _rank < 10 OR (_role = 'moderator' AND _rank < 20) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.chat_rooms WHERE id = _room_id AND archived_at IS NULL) THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF chat_private.mod_rank(_user_id, _room_id) >= _rank THEN RAISE EXCEPTION 'target_protected'; END IF;
  INSERT INTO public.chat_room_members (room_id, user_id, role) VALUES (_room_id, _user_id, _role)
  ON CONFLICT (room_id, user_id) DO UPDATE SET role = EXCLUDED.role;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_add_room_member"(_actor uuid, _room_id uuid, _user_id uuid, _role chat_room_role) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_add_room_member"(_actor uuid, _room_id uuid, _user_id uuid, _role chat_room_role) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_admin_get_settings()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _limits jsonb := '{}'::jsonb; _a text; _rule record;
BEGIN
  PERFORM chat_private.require_admin();
  FOREACH _a IN ARRAY ARRAY['message', 'guest_session_ip', 'room_create', 'private_room_join',
                            'dm_create', 'report', 'reaction'] LOOP
    _rule := chat_private.rate_rule(_a);
    _limits := _limits || jsonb_build_object(_a, jsonb_build_object(
      'max_count', _rule.max_count, 'window_seconds', _rule.window_seconds));
  END LOOP;
  RETURN jsonb_build_object(
    'settings', to_jsonb(chat_private.settings()) - 'id',
    'rate_limits', _limits,
    'rooms', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name,
                         'visibility', r.visibility, 'allow_guests', r.allow_guests) ORDER BY r.sort_order, r.name)
                       FROM public.chat_rooms r WHERE r.archived_at IS NULL), '[]'::jsonb));
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_get_settings"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_get_settings"() TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_list_settings_audit(_limit integer DEFAULT 50)
 RETURNS TABLE(changed_at timestamp with time zone, changed_by uuid, changed_by_name text, setting text, old_value jsonb, new_value jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM chat_private.require_admin();
  RETURN QUERY
  SELECT a.changed_at, a.changed_by, p.display_name, a.setting, a.old_value, a.new_value
  FROM public.chat_settings_audit a LEFT JOIN public.profiles p ON p.id = a.changed_by
  ORDER BY a.changed_at DESC, a.id
  LIMIT least(greatest(coalesce(_limit, 50), 1), 200);
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_list_settings_audit"(_limit integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_list_settings_audit"(_limit integer) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_messaging_history(_type text, _id uuid, _page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE rows jsonb;
BEGIN
 IF NOT public.current_user_has_role('admin') THEN RAISE EXCEPTION 'Administrator access is required'; END IF;
 IF _type NOT IN ('user','guest') OR _type IS NULL OR _id IS NULL OR _page IS NULL OR _page<0 OR _page>10000 THEN RAISE EXCEPTION 'invalid_input'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) INTO rows FROM (SELECT * FROM public.chat_messaging_permission_audit WHERE target_type=_type AND target_id=_id ORDER BY created_at DESC,id LIMIT 31 OFFSET _page*30) a;
 RETURN jsonb_build_object('rows',rows);
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_messaging_history"(_type text, _id uuid, _page integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_messaging_history"(_type text, _id uuid, _page integer) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_messaging_page(_search text DEFAULT ''::text, _page integer DEFAULT 0, _type text DEFAULT 'all'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE rows jsonb;
BEGIN
 IF NOT public.current_user_has_role('admin') THEN RAISE EXCEPTION 'Administrator access is required'; END IF;
 IF _page IS NULL OR _page<0 OR _page>10000 OR _type NOT IN ('all','user','guest') OR _type IS NULL OR length(_search)>100 THEN RAISE EXCEPTION 'invalid_input'; END IF;
 WITH targets AS (
 SELECT 'user'::text AS target_type,id AS target_id,display_name AS name,username,avatar_url,created_at,NULL::timestamptz AS expires_at FROM public.profiles WHERE _type IN ('all','user')
 UNION ALL
 SELECT 'guest',id,nickname,NULL,NULL,created_at,expires_at FROM public.chat_guest_sessions WHERE _type IN ('all','guest')
 ), matched AS (
 SELECT t.*,coalesce(p.lobby_allowed,true) AS lobby_allowed,coalesce(p.dm_allowed,true) AS dm_allowed,coalesce(p.version,0) AS version,coalesce(p.reason,'') AS reason,p.updated_at,p.updated_by
 FROM targets t LEFT JOIN public.chat_messaging_permissions p USING(target_type,target_id)
 WHERE coalesce(_search,'')='' OR position(lower(_search) in lower(t.name))>0 OR position(lower(_search) in lower(coalesce(t.username,'')))>0 OR position(lower(_search) in t.target_id::text)>0
 ORDER BY t.created_at DESC,t.target_type,t.target_id LIMIT 31 OFFSET _page*30
 ) SELECT coalesce(jsonb_agg(to_jsonb(matched)),'[]'::jsonb) INTO rows FROM matched;
 RETURN jsonb_build_object('rows',rows);
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_messaging_page"(_search text, _page integer, _type text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_messaging_page"(_search text, _page integer, _type text) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_set_messaging_permissions(_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE item jsonb; p public.chat_messaging_permissions; t text; uid uuid; v integer; l boolean; d boolean; r text; actor uuid:=auth.uid();
BEGIN
 IF NOT public.current_user_has_role('admin') THEN RAISE EXCEPTION 'Administrator access is required'; END IF;
 IF jsonb_typeof(_changes) IS DISTINCT FROM 'array' OR jsonb_array_length(_changes)<1 OR jsonb_array_length(_changes)>30 THEN RAISE EXCEPTION 'invalid_input'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(_changes)) <> (SELECT count(DISTINCT (x->>'target_type',x->>'target_id')) FROM jsonb_array_elements(_changes) x) THEN RAISE EXCEPTION 'duplicate_target'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_changes) ORDER BY value->>'target_type',value->>'target_id' LOOP
  t:=item->>'target_type'; uid:=(item->>'target_id')::uuid; v:=(item->>'version')::integer; l:=(item->>'lobby_allowed')::boolean; d:=(item->>'dm_allowed')::boolean; r:=coalesce(item->>'reason','');
  IF t IS NULL OR t NOT IN ('user','guest') OR uid IS NULL OR v IS NULL OR v<0 OR l IS NULL OR d IS NULL OR length(r)>500 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF (t='user' AND NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=uid)) OR (t='guest' AND NOT EXISTS(SELECT 1 FROM public.chat_guest_sessions WHERE id=uid)) THEN RAISE EXCEPTION 'target_not_found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chat-messaging:'||t||':'||uid::text,0));
  INSERT INTO public.chat_messaging_permissions(target_type,target_id) VALUES(t,uid) ON CONFLICT DO NOTHING;
  SELECT * INTO p FROM public.chat_messaging_permissions WHERE target_type=t AND target_id=uid FOR UPDATE;
  IF p.version<>v THEN RAISE EXCEPTION 'permission_conflict'; END IF;
  IF p.lobby_allowed IS DISTINCT FROM l THEN INSERT INTO public.chat_messaging_permission_audit(target_type,target_id,permission,old_allowed,new_allowed,admin_id,reason) VALUES(t,uid,'lobby',p.lobby_allowed,l,actor,r); END IF;
  IF p.dm_allowed IS DISTINCT FROM d THEN INSERT INTO public.chat_messaging_permission_audit(target_type,target_id,permission,old_allowed,new_allowed,admin_id,reason) VALUES(t,uid,'dm',p.dm_allowed,d,actor,r); END IF;
  UPDATE public.chat_messaging_permissions SET lobby_allowed=l,dm_allowed=d,reason=r,updated_by=actor,version=version+1 WHERE target_type=t AND target_id=uid;
 END LOOP;
 RETURN jsonb_build_object('saved',true);
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_set_messaging_permissions"(_changes jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_set_messaging_permissions"(_changes jsonb) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_set_room_guest_access(_room_id uuid, _allowed boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid := chat_private.require_admin(); _room public.chat_rooms;
BEGIN
  IF _allowed IS NULL THEN RAISE EXCEPTION 'invalid_setting:allow_guests'; END IF;
  SELECT * INTO _room FROM public.chat_rooms WHERE id = _room_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'room_not_found'; END IF;
  IF _room.visibility = 'private' AND _allowed THEN RAISE EXCEPTION 'invalid_setting:allow_guests'; END IF;
  IF _room.allow_guests IS DISTINCT FROM _allowed THEN
    UPDATE public.chat_rooms SET allow_guests = _allowed WHERE id = _room_id;
    INSERT INTO public.chat_settings_audit (changed_by, setting, old_value, new_value)
    VALUES (_uid, 'room.' || _room.slug || '.allow_guests', to_jsonb(_room.allow_guests), to_jsonb(_allowed));
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_set_room_guest_access"(_room_id uuid, _allowed boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_set_room_guest_access"(_room_id uuid, _allowed boolean) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_admin_update_settings(_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _uid uuid := chat_private.require_admin();
  _old public.chat_settings; _new public.chat_settings;
  _k text; _v jsonb; _a text; _rv jsonb; _rule record; _max int; _win int;
BEGIN
  IF _changes IS NULL OR jsonb_typeof(_changes) <> 'object' THEN RAISE EXCEPTION 'invalid_setting:body'; END IF;
  FOR _k IN SELECT jsonb_object_keys(_changes) LOOP
    IF _k NOT IN ('settings', 'rate_limits') THEN RAISE EXCEPTION 'invalid_setting:%', _k; END IF;
  END LOOP;

  INSERT INTO public.chat_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
  SELECT * INTO _old FROM public.chat_settings WHERE id FOR UPDATE;  -- serialise admin edits
  _new := _old;

  IF _changes ? 'settings' THEN
    IF jsonb_typeof(_changes -> 'settings') <> 'object' THEN RAISE EXCEPTION 'invalid_setting:settings'; END IF;
    FOR _k, _v IN SELECT * FROM jsonb_each(_changes -> 'settings') LOOP
      CASE _k
        WHEN 'guest_session_hours' THEN _new.guest_session_hours := chat_private.cfg_int(_v, _k, 1, 168);
        WHEN 'kick_minutes' THEN _new.kick_minutes := chat_private.cfg_int(_v, _k, 1, 10080);
        WHEN 'message_edit_mode' THEN
          _new.message_edit_mode := chat_private.cfg_text(_v, _k, ARRAY['anytime', 'within_window', 'disabled'])::public.chat_edit_mode;
        WHEN 'message_edit_window_minutes' THEN _new.message_edit_window_minutes := chat_private.cfg_int(_v, _k, 1, 1440);
        WHEN 'guest_access_enabled' THEN _new.guest_access_enabled := chat_private.cfg_bool(_v, _k);
        WHEN 'new_public_rooms_allow_guests' THEN _new.new_public_rooms_allow_guests := chat_private.cfg_bool(_v, _k);
        WHEN 'dm_allow_nobody_option' THEN _new.dm_allow_nobody_option := chat_private.cfg_bool(_v, _k);
        WHEN 'dm_default_privacy' THEN
          _new.dm_default_privacy := chat_private.cfg_text(_v, _k, ARRAY['everyone', 'nobody'])::public.chat_dm_privacy;
        WHEN 'private_room_creation' THEN
          _new.private_room_creation := chat_private.cfg_text(_v, _k, ARRAY['registered', 'staff_only'])::public.chat_private_room_creation;
        WHEN 'private_room_join' THEN
          _new.private_room_join := chat_private.cfg_text(_v, _k, ARRAY['password_or_invite', 'invite_only'])::public.chat_private_room_join;
        ELSE RAISE EXCEPTION 'invalid_setting:%', _k;
      END CASE;
      IF to_jsonb(_old) -> _k IS DISTINCT FROM to_jsonb(_new) -> _k THEN
        INSERT INTO public.chat_settings_audit (changed_by, setting, old_value, new_value)
        VALUES (_uid, _k, to_jsonb(_old) -> _k, to_jsonb(_new) -> _k);
      END IF;
    END LOOP;
    UPDATE public.chat_settings SET
      guest_session_hours = _new.guest_session_hours, kick_minutes = _new.kick_minutes,
      message_edit_mode = _new.message_edit_mode, message_edit_window_minutes = _new.message_edit_window_minutes,
      guest_access_enabled = _new.guest_access_enabled, new_public_rooms_allow_guests = _new.new_public_rooms_allow_guests,
      dm_allow_nobody_option = _new.dm_allow_nobody_option, dm_default_privacy = _new.dm_default_privacy,
      private_room_creation = _new.private_room_creation, private_room_join = _new.private_room_join,
      updated_at = now(), updated_by = _uid
    WHERE id;
  END IF;

  IF _changes ? 'rate_limits' THEN
    IF jsonb_typeof(_changes -> 'rate_limits') <> 'object' THEN RAISE EXCEPTION 'invalid_setting:rate_limits'; END IF;
    FOR _a, _rv IN SELECT * FROM jsonb_each(_changes -> 'rate_limits') LOOP
      IF _a NOT IN ('message', 'guest_session_ip', 'room_create', 'private_room_join', 'dm_create', 'report', 'reaction')
         OR jsonb_typeof(_rv) <> 'object' THEN
        RAISE EXCEPTION 'invalid_setting:rate_limits.%', _a;
      END IF;
      FOR _k IN SELECT jsonb_object_keys(_rv) LOOP
        IF _k NOT IN ('max_count', 'window_seconds') THEN RAISE EXCEPTION 'invalid_setting:rate_limits.%.%', _a, _k; END IF;
      END LOOP;
      _rule := chat_private.rate_rule(_a);
      _max := CASE WHEN _rv ? 'max_count'
                   THEN chat_private.cfg_int(_rv -> 'max_count', 'rate_limits.' || _a || '.max_count', 1, 10000)
                   ELSE _rule.max_count END;
      _win := CASE WHEN _rv ? 'window_seconds'
                   THEN chat_private.cfg_int(_rv -> 'window_seconds', 'rate_limits.' || _a || '.window_seconds', 1, 86400)
                   ELSE _rule.window_seconds END;
      IF _max IS DISTINCT FROM _rule.max_count OR _win IS DISTINCT FROM _rule.window_seconds THEN
        INSERT INTO public.chat_rate_limit_settings AS r (action, max_count, window_seconds, updated_at, updated_by)
        VALUES (_a, _max, _win, now(), _uid)
        ON CONFLICT (action) DO UPDATE SET max_count = EXCLUDED.max_count,
          window_seconds = EXCLUDED.window_seconds, updated_at = now(), updated_by = _uid;
        INSERT INTO public.chat_settings_audit (changed_by, setting, old_value, new_value)
        VALUES (_uid, 'rate_limits.' || _a,
                jsonb_build_object('max_count', _rule.max_count, 'window_seconds', _rule.window_seconds),
                jsonb_build_object('max_count', _max, 'window_seconds', _win));
      END IF;
    END LOOP;
  END IF;

  RETURN public.chat_admin_get_settings();
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_admin_update_settings"(_changes jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_admin_update_settings"(_changes jsonb) TO "authenticated";

CREATE OR REPLACE FUNCTION public.chat_assert_messaging_permission(_type text, _id uuid, _dm boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE p public.chat_messaging_permissions;
BEGIN
 IF _type NOT IN ('user','guest') OR _id IS NULL OR _dm IS NULL THEN RAISE EXCEPTION 'invalid_sender'; END IF;
 PERFORM pg_advisory_xact_lock_shared(hashtextextended('chat-messaging:'||_type||':'||_id::text,0));
 SELECT * INTO p FROM public.chat_messaging_permissions WHERE target_type=_type AND target_id=_id;
 IF (_dm AND p.dm_allowed=false) THEN RAISE EXCEPTION 'dm_messaging_restricted'; END IF;
 IF (NOT _dm AND p.lobby_allowed=false) THEN RAISE EXCEPTION 'lobby_messaging_restricted'; END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_assert_messaging_permission"(_type text, _id uuid, _dm boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_assert_messaging_permission"(_type text, _id uuid, _dm boolean) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_can_access_topic(_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR _topic IS NULL THEN RETURN false; END IF;
  IF _topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN chat_private.can_read_room(substr(_topic, 6)::uuid, _uid);
  ELSIF _topic ~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN chat_private.is_conversation_member(substr(_topic, 4)::uuid, _uid);
  ELSIF _topic ~ '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN substr(_topic, 6)::uuid = _uid;
  END IF;
  RETURN false;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_can_access_topic"(_topic text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_can_access_topic"(_topic text) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_can_access_topic"(_topic text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_can_moderate_room(_room_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.mod_rank((select auth.uid()), _room_id) >= 10
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_can_moderate_room"(_room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_can_moderate_room"(_room_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_can_moderate_room"(_room_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_can_read_room(_room_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.can_read_room(_room_id, (select auth.uid()))
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_can_read_room"(_room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_can_read_room"(_room_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_can_read_room"(_room_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_can_send_typing(_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid := auth.uid(); _id uuid;
BEGIN
  IF _uid IS NULL OR _topic IS NULL THEN RETURN false; END IF;
  IF _topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    _id := substr(_topic, 6)::uuid;
    RETURN chat_private.can_read_room(_id, _uid) AND NOT chat_private.is_restricted('mute', _uid, NULL, _id);
  ELSIF _topic ~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN chat_private.dm_block_reason(substr(_topic, 4)::uuid, _uid) IS NULL;
  END IF;
  RETURN false;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_can_send_typing"(_topic text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_can_send_typing"(_topic text) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_can_send_typing"(_topic text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_can_view_attachment(_storage_path text, _user_id uuid, _guest_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_attachments a
    JOIN public.chat_messages m ON m.id = a.message_id
    WHERE a.storage_path = _storage_path AND m.deleted_at IS NULL
      AND chat_private.can_read_message(m.id, _user_id, _guest_id))
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_can_view_attachment"(_storage_path text, _user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_can_view_attachment"(_storage_path text, _user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_claim_guest_session(_user_id uuid, _guest_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r record; _other_user uuid; _other_guest uuid; _b text; _key text; _existing uuid; _n integer := 0;
BEGIN
  IF _user_id IS NULL OR _guest_id IS NULL THEN RAISE EXCEPTION 'invalid_participants'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chat_claim:' || _guest_id::text, 0));
  IF NOT chat_private.guest_is_valid(_guest_id) THEN RETURN 0; END IF;

  FOR r IN SELECT gm.conversation_id AS cid, gm.last_read_seq, gm.hidden_at
           FROM public.chat_guest_conversation_members gm
           WHERE gm.guest_session_id = _guest_id FOR UPDATE LOOP
    _other_user := NULL; _other_guest := NULL;
    SELECT cm.user_id INTO _other_user FROM public.chat_conversation_members cm
    WHERE cm.conversation_id = r.cid LIMIT 1;
    IF _other_user IS NULL THEN
      SELECT gm.guest_session_id INTO _other_guest FROM public.chat_guest_conversation_members gm
      WHERE gm.conversation_id = r.cid AND gm.guest_session_id <> _guest_id LIMIT 1;
    END IF;
    -- A chat with one's own account, or one with nobody left, has nothing to hand over.
    CONTINUE WHEN _other_user = _user_id OR (_other_user IS NULL AND _other_guest IS NULL);

    _b := coalesce(_other_user::text, 'g' || _other_guest::text);
    _key := CASE WHEN _user_id::text < _b THEN _user_id::text || ':' || _b ELSE _b || ':' || _user_id::text END;
    SELECT c.id INTO _existing FROM public.chat_conversations c WHERE c.pair_key = _key AND c.id <> r.cid;

    IF _existing IS NOT NULL THEN
      -- The account already talks to this person: fold the guest history into that conversation.
      UPDATE public.chat_messages m
      SET conversation_id = _existing,
          sender_user_id = CASE WHEN m.sender_guest_id = _guest_id THEN _user_id ELSE m.sender_user_id END,
          sender_guest_id = CASE WHEN m.sender_guest_id = _guest_id THEN NULL ELSE m.sender_guest_id END
      WHERE m.conversation_id = r.cid;
      UPDATE public.chat_conversations c
      SET last_message_at = (SELECT max(m.created_at) FROM public.chat_messages m WHERE m.conversation_id = _existing)
      WHERE c.id = _existing;
      UPDATE public.chat_conversations c SET last_message_at = NULL WHERE c.id = r.cid;
      DELETE FROM public.chat_guest_conversation_members gm WHERE gm.conversation_id = r.cid;
      DELETE FROM public.chat_conversation_members cm WHERE cm.conversation_id = r.cid;
      UPDATE public.chat_conversation_members cm SET hidden_at = NULL
      WHERE cm.conversation_id = _existing AND cm.user_id = _user_id;
    ELSE
      UPDATE public.chat_conversations c SET pair_key = _key WHERE c.id = r.cid;
      INSERT INTO public.chat_conversation_members (conversation_id, user_id, hidden_at)
      VALUES (r.cid, _user_id, r.hidden_at) ON CONFLICT DO NOTHING;
      DELETE FROM public.chat_guest_conversation_members gm
      WHERE gm.conversation_id = r.cid AND gm.guest_session_id = _guest_id;
      UPDATE public.chat_messages m SET sender_user_id = _user_id, sender_guest_id = NULL
      WHERE m.conversation_id = r.cid AND m.sender_guest_id = _guest_id;
      INSERT INTO public.chat_read_pointers AS rp (user_id, conversation_id, last_read_seq)
      VALUES (_user_id, r.cid, r.last_read_seq)
      ON CONFLICT (user_id, conversation_id) WHERE conversation_id IS NOT NULL DO UPDATE
        SET last_read_seq = greatest(rp.last_read_seq, EXCLUDED.last_read_seq), read_at = now();
    END IF;
    _n := _n + 1;
  END LOOP;

  INSERT INTO public.chat_guest_claims (guest_session_id, user_id, conversations_moved)
  VALUES (_guest_id, _user_id, _n) ON CONFLICT DO NOTHING;
  UPDATE public.chat_guest_sessions SET revoked_at = now() WHERE id = _guest_id AND revoked_at IS NULL;
  RETURN _n;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_claim_guest_session"(_user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_claim_guest_session"(_user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_cleanup()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE public.chat_guest_sessions SET revoked_at = now() WHERE revoked_at IS NULL AND expires_at <= now();
  DELETE FROM public.chat_user_presence WHERE last_seen_at < now() - interval '1 day';
  DELETE FROM public.chat_rate_buckets WHERE window_start < now() - interval '1 day';
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_cleanup"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_cleanup"() TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_create_guest_session(_token_hash text, _nickname text, _gender text, _ip_hash text)
 RETURNS TABLE(id uuid, nickname text, gender text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _nick text := btrim(coalesce(_nickname, '')); _cfg public.chat_settings := chat_private.settings();
BEGIN
  IF NOT _cfg.guest_access_enabled THEN RAISE EXCEPTION 'guest_access_disabled'; END IF;
  IF _nick !~ '^[A-Za-z0-9_ ]{2,24}$' THEN RAISE EXCEPTION 'invalid_nickname'; END IF;
  IF _ip_hash IS NOT NULL THEN
    PERFORM chat_private.hit_rate_limit('guest_ip:' || _ip_hash, 'guest_session_ip');
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = lower(_nick)) THEN
    RAISE EXCEPTION 'nickname_taken';
  END IF;
  UPDATE public.chat_guest_sessions g SET revoked_at = now()
  WHERE lower(g.nickname) = lower(_nick) AND g.revoked_at IS NULL AND g.expires_at <= now();
  BEGIN
    RETURN QUERY
    INSERT INTO public.chat_guest_sessions AS g (token_hash, nickname, gender, ip_hash, expires_at)
    VALUES (_token_hash, _nick, _gender, _ip_hash, now() + make_interval(hours => _cfg.guest_session_hours))
    RETURNING g.id, g.nickname, g.gender, g.expires_at;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'nickname_taken';
  END;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_create_guest_session"(_token_hash text, _nickname text, _gender text, _ip_hash text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_create_guest_session"(_token_hash text, _nickname text, _gender text, _ip_hash text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_create_room(_actor uuid, _slug text, _name text, _description text, _visibility chat_room_visibility, _allow_guests boolean, _password text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _id uuid; _cfg public.chat_settings := chat_private.settings();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _actor) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF chat_private.is_restricted('ban', _actor, NULL, NULL) THEN RAISE EXCEPTION 'restricted'; END IF;
  IF _visibility = 'public' AND chat_private.mod_rank(_actor, NULL) < 30 THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _visibility = 'private' AND _cfg.private_room_creation = 'staff_only'
     AND chat_private.mod_rank(_actor, NULL) < 30 THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _password IS NOT NULL AND (_visibility = 'public' OR char_length(_password) < 4) THEN
    RAISE EXCEPTION 'invalid_password';
  END IF;
  PERFORM chat_private.hit_rate_limit('room_create:' || _actor::text, 'room_create');
  INSERT INTO public.chat_rooms (slug, name, description, visibility, allow_guests, owner_id)
  VALUES (_slug, _name, _description, _visibility,
          CASE WHEN _visibility = 'private' THEN false
               ELSE coalesce(_allow_guests, _cfg.new_public_rooms_allow_guests) END, _actor)
  RETURNING id INTO _id;
  INSERT INTO public.chat_room_members (room_id, user_id, role) VALUES (_id, _actor, 'owner');
  IF _password IS NOT NULL THEN
    INSERT INTO public.chat_room_secrets (room_id, password_hash)
    VALUES (_id, extensions.crypt(_password, extensions.gen_salt('bf')));
  END IF;
  RETURN _id;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_create_room"(_actor uuid, _slug text, _name text, _description text, _visibility chat_room_visibility, _allow_guests boolean, _password text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_create_room"(_actor uuid, _slug text, _name text, _description text, _visibility chat_room_visibility, _allow_guests boolean, _password text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_delete_message(_user_id uuid, _guest_id uuid, _message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _m public.chat_messages; _reason text;
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
  SELECT * INTO _m FROM public.chat_messages WHERE id = _message_id FOR UPDATE;
  IF NOT FOUND OR _m.kind = 'system' THEN RAISE EXCEPTION 'message_not_found'; END IF;
  IF NOT coalesce((_user_id IS NOT NULL AND _m.sender_user_id = _user_id)
               OR (_guest_id IS NOT NULL AND _m.sender_guest_id = _guest_id
                   AND chat_private.guest_is_valid(_guest_id)), false) THEN
    RAISE EXCEPTION 'not_owner';
  END IF;
  IF _m.conversation_id IS NOT NULL THEN
    _reason := chat_private.dm_block_reason(_m.conversation_id, _user_id, _guest_id);
    IF _reason IS NOT NULL THEN RAISE EXCEPTION '%', _reason; END IF;
  END IF;
  IF _m.deleted_at IS NULL THEN
    UPDATE public.chat_messages SET deleted_at = now(), deleted_by = _user_id WHERE id = _message_id;
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_delete_message"(_user_id uuid, _guest_id uuid, _message_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_delete_message"(_user_id uuid, _guest_id uuid, _message_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_dm_send_reason(_conversation_id uuid, _user_id uuid, _guest_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.dm_block_reason(_conversation_id, _user_id, _guest_id)
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_dm_send_reason"(_conversation_id uuid, _user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_dm_send_reason"(_conversation_id uuid, _user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_edit_message(_user_id uuid, _guest_id uuid, _message_id uuid, _body text)
 RETURNS chat_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _m public.chat_messages; _reason text; _cfg public.chat_settings := chat_private.settings();
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
  IF _cfg.message_edit_mode = 'disabled' THEN RAISE EXCEPTION 'editing_disabled'; END IF;
  _body := nullif(btrim(coalesce(_body, '')), '');
  IF _body IS NULL THEN RAISE EXCEPTION 'empty_message'; END IF;
  IF char_length(_body) > 2000 THEN RAISE EXCEPTION 'message_too_long'; END IF;
  SELECT * INTO _m FROM public.chat_messages WHERE id = _message_id FOR UPDATE;
  IF NOT FOUND OR _m.deleted_at IS NOT NULL OR _m.kind = 'system' THEN RAISE EXCEPTION 'message_not_found'; END IF;
  -- coalesce: a NULL comparison must never count as ownership
  IF NOT coalesce((_user_id IS NOT NULL AND _m.sender_user_id = _user_id)
               OR (_guest_id IS NOT NULL AND _m.sender_guest_id = _guest_id), false) THEN
    RAISE EXCEPTION 'not_owner';
  END IF;
  IF _cfg.message_edit_mode = 'within_window'
     AND _m.created_at < now() - make_interval(mins => _cfg.message_edit_window_minutes) THEN
    RAISE EXCEPTION 'edit_window_passed';
  END IF;
  IF _m.conversation_id IS NOT NULL THEN
    _reason := chat_private.dm_block_reason(_m.conversation_id, _user_id, _guest_id);
    IF _reason IS NOT NULL THEN RAISE EXCEPTION '%', _reason; END IF;
  ELSIF _guest_id IS NOT NULL THEN
    IF NOT chat_private.guest_can_read_room(_m.room_id, _guest_id)
       OR chat_private.is_restricted('mute', NULL, _guest_id, _m.room_id) THEN RAISE EXCEPTION 'restricted'; END IF;
  ELSE
    IF NOT chat_private.can_read_room(_m.room_id, _user_id)
       OR chat_private.is_restricted('mute', _user_id, NULL, _m.room_id) THEN RAISE EXCEPTION 'restricted'; END IF;
  END IF;
  UPDATE public.chat_messages SET body = _body WHERE id = _message_id RETURNING * INTO _m;
  RETURN _m;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_edit_message"(_user_id uuid, _guest_id uuid, _message_id uuid, _body text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_edit_message"(_user_id uuid, _guest_id uuid, _message_id uuid, _body text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_enforce_messaging_permission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.sender_user_id IS DISTINCT FROM OLD.sender_user_id OR NEW.sender_guest_id IS DISTINCT FROM OLD.sender_guest_id OR NEW.room_id IS DISTINCT FROM OLD.room_id OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id THEN RAISE EXCEPTION 'invalid_message_identity'; END IF;
  IF NEW.deleted_at IS NOT NULL OR (NEW.body IS NOT DISTINCT FROM OLD.body AND NEW.kind IS NOT DISTINCT FROM OLD.kind) THEN RETURN NEW; END IF;
 END IF;
 PERFORM public.chat_assert_messaging_permission(CASE WHEN NEW.sender_user_id IS NOT NULL THEN 'user' ELSE 'guest' END,coalesce(NEW.sender_user_id,NEW.sender_guest_id),NEW.conversation_id IS NOT NULL);
 RETURN NEW;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_enforce_messaging_permission"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_enforce_rate_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.kind <> 'system' THEN
    PERFORM chat_private.hit_rate_limit(
      'msg:' || CASE WHEN NEW.sender_user_id IS NOT NULL THEN 'u:' || NEW.sender_user_id::text
                     ELSE 'g:' || NEW.sender_guest_id::text END,
      'message');
  END IF;
  RETURN NEW;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_enforce_rate_limit"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_get_client_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
    'message_edit_mode', s.message_edit_mode,
    'message_edit_window_minutes', s.message_edit_window_minutes,
    'dm_allow_nobody_option', s.dm_allow_nobody_option)
  FROM chat_private.settings() s
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_get_client_settings"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_get_client_settings"() TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_get_client_settings"() TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_heartbeat(_user_id uuid, _guest_id uuid, _room_id uuid, _status text DEFAULT 'online'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _name text; _avatar text; _gender text;
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
  IF _guest_id IS NOT NULL THEN
    SELECT nickname, gender INTO _name, _gender FROM public.chat_guest_sessions
    WHERE id = _guest_id AND revoked_at IS NULL AND expires_at > now();
    IF _name IS NULL THEN RAISE EXCEPTION 'guest_session_invalid'; END IF;
    IF _room_id IS NOT NULL AND NOT chat_private.guest_can_read_room(_room_id, _guest_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
    UPDATE public.chat_guest_sessions SET last_seen_at = now() WHERE id = _guest_id;
  ELSE
    SELECT display_name, avatar_url, gender INTO _name, _avatar, _gender FROM public.profiles WHERE id = _user_id;
    IF _name IS NULL THEN RAISE EXCEPTION 'profile_missing'; END IF;
    IF _room_id IS NOT NULL AND NOT chat_private.can_read_room(_room_id, _user_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
  END IF;
  INSERT INTO public.chat_user_presence AS p
    (presence_key, user_id, guest_session_id, display_name, avatar_url, gender, room_id, status, last_seen_at)
  VALUES (CASE WHEN _user_id IS NOT NULL THEN 'u:' || _user_id::text ELSE 'g:' || _guest_id::text END,
          _user_id, _guest_id, _name, _avatar, _gender, _room_id, coalesce(_status, 'online'), now())
  ON CONFLICT (presence_key) DO UPDATE SET
    display_name = EXCLUDED.display_name, avatar_url = EXCLUDED.avatar_url, gender = EXCLUDED.gender,
    room_id = EXCLUDED.room_id, status = EXCLUDED.status, last_seen_at = now();
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_heartbeat"(_user_id uuid, _guest_id uuid, _room_id uuid, _status text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_heartbeat"(_user_id uuid, _guest_id uuid, _room_id uuid, _status text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_is_conversation_member(_conversation_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.is_conversation_member(_conversation_id, (select auth.uid()))
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_is_conversation_member"(_conversation_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_is_conversation_member"(_conversation_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_is_conversation_member"(_conversation_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_is_staff()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.is_staff((select auth.uid()))
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_is_staff"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_is_staff"() TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."chat_is_staff"() TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_join_room(_user_id uuid, _room_id uuid, _password text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _room public.chat_rooms; _hash text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO _room FROM public.chat_rooms WHERE id = _room_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'room_not_found'; END IF;
  IF chat_private.is_restricted('ban', _user_id, NULL, _room_id) THEN RAISE EXCEPTION 'restricted'; END IF;
  IF EXISTS (SELECT 1 FROM public.chat_room_members WHERE room_id = _room_id AND user_id = _user_id) THEN
    RETURN 'already_member';
  END IF;
  IF _room.visibility = 'private' THEN
    IF (chat_private.settings()).private_room_join = 'invite_only' THEN RETURN 'denied'; END IF;
    PERFORM chat_private.hit_rate_limit('room_join:' || _user_id::text, 'private_room_join');
    SELECT password_hash INTO _hash FROM public.chat_room_secrets WHERE room_id = _room_id;
    IF _hash IS NULL OR _password IS NULL OR extensions.crypt(_password, _hash) <> _hash THEN
      RETURN 'denied';
    END IF;
  END IF;
  INSERT INTO public.chat_room_members (room_id, user_id) VALUES (_room_id, _user_id) ON CONFLICT DO NOTHING;
  RETURN 'joined';
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_join_room"(_user_id uuid, _room_id uuid, _password text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_join_room"(_user_id uuid, _room_id uuid, _password text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_leave_room(_user_id uuid, _room_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF chat_private.room_role(_room_id, _user_id) = 'owner' THEN RAISE EXCEPTION 'owner_must_transfer'; END IF;
  DELETE FROM public.chat_room_members WHERE room_id = _room_id AND user_id = _user_id;
  DELETE FROM public.chat_user_presence WHERE user_id = _user_id AND room_id = _room_id;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_leave_room"(_user_id uuid, _room_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_leave_room"(_user_id uuid, _room_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_list_conversations(_user_id uuid, _guest_id uuid)
 RETURNS TABLE(id uuid, other_user_id uuid, other_guest_id uuid, other_name text, other_online boolean, other_available boolean, last_message_at timestamp with time zone, last_body text, last_from_me boolean, unread integer, closed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH mine AS (
    SELECT cm.conversation_id AS cid,
           coalesce((SELECT rp.last_read_seq FROM public.chat_read_pointers rp
                     WHERE rp.user_id = _user_id AND rp.conversation_id = cm.conversation_id), 0) AS read_seq,
           cm.hidden_at IS NOT NULL AS closed
    FROM public.chat_conversation_members cm
    WHERE _user_id IS NOT NULL AND _guest_id IS NULL AND cm.user_id = _user_id
    UNION ALL
    SELECT gm.conversation_id, gm.last_read_seq, gm.hidden_at IS NOT NULL
    FROM public.chat_guest_conversation_members gm
    WHERE _guest_id IS NOT NULL AND _user_id IS NULL AND gm.guest_session_id = _guest_id
      AND chat_private.guest_is_valid(_guest_id)
  )
  SELECT c.id, ou.user_id, og.guest_session_id,
         coalesce(p.display_name, g.nickname, 'Yaarzo user'),
         EXISTS (SELECT 1 FROM public.chat_user_presence pr
                 WHERE pr.last_seen_at > now() - interval '60 seconds'
                   AND (pr.user_id = ou.user_id OR pr.guest_session_id = og.guest_session_id)),
         ou.user_id IS NOT NULL OR (g.revoked_at IS NULL AND g.expires_at > now()),
         c.last_message_at, lm.body, coalesce(lm.from_me, false),
         (SELECT count(*)::int FROM public.chat_messages m
          WHERE m.conversation_id = c.id AND m.seq > mine.read_seq AND m.deleted_at IS NULL
            AND NOT (m.sender_user_id IS NOT DISTINCT FROM _user_id
                     AND m.sender_guest_id IS NOT DISTINCT FROM _guest_id)),
         mine.closed
  FROM mine
  JOIN public.chat_conversations c ON c.id = mine.cid
  LEFT JOIN LATERAL (
    SELECT cm2.user_id FROM public.chat_conversation_members cm2
    WHERE cm2.conversation_id = c.id AND cm2.user_id IS DISTINCT FROM _user_id LIMIT 1) ou ON true
  LEFT JOIN LATERAL (
    SELECT gm2.guest_session_id FROM public.chat_guest_conversation_members gm2
    WHERE gm2.conversation_id = c.id AND gm2.guest_session_id IS DISTINCT FROM _guest_id LIMIT 1) og
    ON ou.user_id IS NULL
  LEFT JOIN public.profiles p ON p.id = ou.user_id
  LEFT JOIN public.chat_guest_sessions g ON g.id = og.guest_session_id
  LEFT JOIN LATERAL (
    SELECT left(m.body, 80) AS body,
           (m.sender_user_id IS NOT DISTINCT FROM _user_id
            AND m.sender_guest_id IS NOT DISTINCT FROM _guest_id) AS from_me
    FROM public.chat_messages m
    WHERE m.conversation_id = c.id AND m.deleted_at IS NULL
    ORDER BY m.seq DESC LIMIT 1) lm ON true
  WHERE ou.user_id IS NOT NULL OR og.guest_session_id IS NOT NULL
  ORDER BY c.last_message_at DESC NULLS LAST
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_list_conversations"(_user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_list_conversations"(_user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_list_messages(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _before_seq bigint DEFAULT NULL::bigint, _after_seq bigint DEFAULT NULL::bigint, _limit integer DEFAULT 50)
 RETURNS SETOF chat_messages
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _lim int := least(greatest(coalesce(_limit, 50), 1), 100);
BEGIN
  IF (_room_id IS NULL) = (_conversation_id IS NULL) THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
  IF _room_id IS NOT NULL THEN
    IF NOT ((_user_id IS NOT NULL AND chat_private.can_read_room(_room_id, _user_id))
         OR (_guest_id IS NOT NULL AND chat_private.guest_can_read_room(_room_id, _guest_id))) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
  ELSIF NOT (chat_private.is_conversation_member(_conversation_id, _user_id)
          OR chat_private.guest_is_conversation_member(_conversation_id, _guest_id)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF _after_seq IS NOT NULL THEN
    RETURN QUERY
    SELECT m.* FROM public.chat_messages m
    WHERE m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id
      AND m.seq > _after_seq
      AND (_user_id IS NULL OR m.sender_user_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.chat_user_blocks b WHERE b.blocker_id = _user_id AND b.blocked_id = m.sender_user_id))
    ORDER BY m.seq ASC LIMIT _lim;
  ELSE
    RETURN QUERY
    SELECT p.* FROM (
      SELECT m.* FROM public.chat_messages m
      WHERE m.room_id IS NOT DISTINCT FROM _room_id AND m.conversation_id IS NOT DISTINCT FROM _conversation_id
        AND (_before_seq IS NULL OR m.seq < _before_seq)
        AND (_user_id IS NULL OR m.sender_user_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.chat_user_blocks b WHERE b.blocker_id = _user_id AND b.blocked_id = m.sender_user_id))
      ORDER BY m.seq DESC LIMIT _lim) p
    ORDER BY p.seq ASC;
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_list_messages"(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _before_seq bigint, _after_seq bigint, _limit integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_list_messages"(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _before_seq bigint, _after_seq bigint, _limit integer) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_list_presence(_room_id uuid, _user_id uuid, _guest_id uuid)
 RETURNS TABLE(presence_key text, user_id uuid, display_name text, avatar_url text, gender text, status text, is_guest boolean, last_seen_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT ((_user_id IS NOT NULL AND chat_private.can_read_room(_room_id, _user_id))
       OR (_guest_id IS NOT NULL AND chat_private.guest_can_read_room(_room_id, _guest_id))) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT p.presence_key, p.user_id, p.display_name, p.avatar_url, p.gender, p.status,
         p.guest_session_id IS NOT NULL, p.last_seen_at
  FROM public.chat_user_presence p
  WHERE p.room_id = _room_id AND p.last_seen_at > now() - interval '60 seconds'
  ORDER BY p.display_name;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_list_presence"(_room_id uuid, _user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_list_presence"(_room_id uuid, _user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_mark_read(_user_id uuid, _room_id uuid, _conversation_id uuid, _seq bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (_room_id IS NULL) = (_conversation_id IS NULL) THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF _room_id IS NOT NULL THEN
    IF NOT chat_private.can_read_room(_room_id, _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
    INSERT INTO public.chat_read_pointers AS rp (user_id, room_id, last_read_seq) VALUES (_user_id, _room_id, _seq)
    ON CONFLICT (user_id, room_id) WHERE room_id IS NOT NULL DO UPDATE
      SET last_read_seq = greatest(rp.last_read_seq, EXCLUDED.last_read_seq), read_at = now();
  ELSE
    IF NOT chat_private.is_conversation_member(_conversation_id, _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
    INSERT INTO public.chat_read_pointers AS rp (user_id, conversation_id, last_read_seq) VALUES (_user_id, _conversation_id, _seq)
    ON CONFLICT (user_id, conversation_id) WHERE conversation_id IS NOT NULL DO UPDATE
      SET last_read_seq = greatest(rp.last_read_seq, EXCLUDED.last_read_seq), read_at = now();
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_mark_read"(_user_id uuid, _room_id uuid, _conversation_id uuid, _seq bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_mark_read"(_user_id uuid, _room_id uuid, _conversation_id uuid, _seq bigint) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_mark_read_guest(_guest_id uuid, _conversation_id uuid, _seq bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT chat_private.guest_is_conversation_member(_conversation_id, _guest_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.chat_guest_conversation_members gm
  SET last_read_seq = greatest(gm.last_read_seq, coalesce(_seq, 0)), read_at = now()
  WHERE gm.conversation_id = _conversation_id AND gm.guest_session_id = _guest_id;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_mark_read_guest"(_guest_id uuid, _conversation_id uuid, _seq bigint) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_mark_read_guest"(_guest_id uuid, _conversation_id uuid, _seq bigint) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_message_before_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    NEW.body := NULL;
  ELSIF NEW.body IS DISTINCT FROM OLD.body THEN
    NEW.edited_at := now();
  END IF;
  RETURN NEW;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_message_before_update"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_messaging_permission_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN NEW.updated_at=now(); RETURN NEW; END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_messaging_permission_touch"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_messaging_permission_touch"() TO PUBLIC;

CREATE OR REPLACE FUNCTION public.chat_moderate(_actor uuid, _action chat_mod_action, _room_id uuid, _target_user uuid, _target_guest uuid, _message_id uuid, _reason text DEFAULT NULL::text, _duration interval DEFAULT NULL::interval)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _m public.chat_messages; _rank int; _until timestamptz; _id uuid;
BEGIN
  IF _action = 'delete_message' THEN
    SELECT * INTO _m FROM public.chat_messages WHERE id = _message_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'message_not_found'; END IF;
    _room_id := _m.room_id; -- NULL for DMs -> staff only
    _target_user := _m.sender_user_id; _target_guest := _m.sender_guest_id;
  ELSE
    IF (_target_user IS NULL) = (_target_guest IS NULL) THEN RAISE EXCEPTION 'invalid_target'; END IF;
    IF _action = 'kick' AND _room_id IS NULL THEN RAISE EXCEPTION 'invalid_target'; END IF;
  END IF;

  _rank := chat_private.mod_rank(_actor, _room_id);
  IF (_room_id IS NULL AND _rank < 30) OR _rank < 10 THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _target_user IS NOT NULL AND _target_user = _actor AND _action <> 'delete_message' THEN
    RAISE EXCEPTION 'cannot_moderate_self';
  END IF;
  IF _target_user IS NOT NULL AND _target_user <> _actor
     AND chat_private.mod_rank(_target_user, _room_id) >= _rank THEN
    RAISE EXCEPTION 'target_protected';
  END IF;

  _until := CASE WHEN _action = 'kick'
                   THEN now() + coalesce(_duration, make_interval(mins => (chat_private.settings()).kick_minutes))
                 WHEN _duration IS NOT NULL THEN now() + _duration END;

  IF _action IN ('mute', 'ban', 'kick') THEN
    INSERT INTO public.chat_restrictions (kind, room_id, user_id, guest_session_id, reason, created_by, expires_at)
    VALUES ((CASE WHEN _action = 'mute' THEN 'mute' ELSE 'ban' END)::public.chat_restriction,
            _room_id, _target_user, _target_guest, _reason, _actor, _until);
    IF _action IN ('ban', 'kick') AND _room_id IS NOT NULL THEN
      IF _target_user IS NOT NULL THEN
        DELETE FROM public.chat_room_members WHERE room_id = _room_id AND user_id = _target_user AND role <> 'owner';
      END IF;
      DELETE FROM public.chat_user_presence
      WHERE room_id = _room_id
        AND (user_id = _target_user OR guest_session_id = _target_guest);
    END IF;
  ELSIF _action IN ('unmute', 'unban') THEN
    UPDATE public.chat_restrictions SET revoked_at = now()
    WHERE kind = (CASE WHEN _action = 'unmute' THEN 'mute' ELSE 'ban' END)::public.chat_restriction
      AND revoked_at IS NULL
      AND room_id IS NOT DISTINCT FROM _room_id
      AND (user_id = _target_user OR guest_session_id = _target_guest);
  ELSIF _action = 'delete_message' THEN
    UPDATE public.chat_messages SET deleted_at = now(), deleted_by = _actor
    WHERE id = _message_id AND deleted_at IS NULL;
  END IF; -- 'warn' is logged only

  INSERT INTO public.chat_moderation_actions
    (room_id, target_user_id, target_guest_id, message_id, actor_user_id, action, reason, expires_at)
  VALUES (_room_id, _target_user, _target_guest, _message_id, _actor, _action, _reason, _until)
  RETURNING id INTO _id;
  RETURN _id;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_moderate"(_actor uuid, _action chat_mod_action, _room_id uuid, _target_user uuid, _target_guest uuid, _message_id uuid, _reason text, _duration interval) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_moderate"(_actor uuid, _action chat_mod_action, _room_id uuid, _target_user uuid, _target_guest uuid, _message_id uuid, _reason text, _duration interval) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_open_dm(_from uuid, _to uuid)
 RETURNS TABLE(conversation_id uuid, can_send boolean, reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _key text; _id uuid; _reason text;
BEGIN
  IF _from IS NULL OR _to IS NULL OR _from = _to THEN RAISE EXCEPTION 'invalid_participants'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _from) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _to) THEN RAISE EXCEPTION 'user_not_found'; END IF;
  _key := CASE WHEN _from < _to THEN _from::text || ':' || _to::text ELSE _to::text || ':' || _from::text END;

  SELECT c.id INTO _id FROM public.chat_conversations c WHERE c.pair_key = _key;
  IF _id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.chat_user_blocks WHERE blocker_id = _from AND blocked_id = _to) THEN
      RAISE EXCEPTION 'you_blocked';
    END IF;
    IF EXISTS (SELECT 1 FROM public.chat_user_blocks WHERE blocker_id = _to AND blocked_id = _from) THEN
      RAISE EXCEPTION 'unavailable';
    END IF;
    IF chat_private.dm_privacy(_from) = 'nobody' THEN RAISE EXCEPTION 'dms_closed_by_you'; END IF;
    IF chat_private.dm_privacy(_to) = 'nobody' THEN RAISE EXCEPTION 'dms_closed'; END IF;
    IF chat_private.is_restricted('ban', _from, NULL, NULL) THEN RAISE EXCEPTION 'restricted'; END IF;
    PERFORM chat_private.hit_rate_limit('dm_open:' || _from::text, 'dm_create');
    INSERT INTO public.chat_conversations (pair_key) VALUES (_key)
      ON CONFLICT (pair_key) DO NOTHING RETURNING id INTO _id;
    IF _id IS NULL THEN
      SELECT c.id INTO _id FROM public.chat_conversations c WHERE c.pair_key = _key;
    END IF;
    INSERT INTO public.chat_conversation_members (conversation_id, user_id)
      VALUES (_id, _from), (_id, _to) ON CONFLICT DO NOTHING;
  ELSE
    UPDATE public.chat_conversation_members cm SET hidden_at = NULL
    WHERE cm.conversation_id = _id AND cm.user_id = _from;
  END IF;

  _reason := chat_private.dm_block_reason(_id, _from);
  RETURN QUERY SELECT _id, _reason IS NULL, _reason;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_open_dm"(_from uuid, _to uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_open_dm"(_from uuid, _to uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_open_dm_any(_from_user uuid, _from_guest uuid, _to_user uuid, _to_guest uuid)
 RETURNS TABLE(conversation_id uuid, can_send boolean, reason text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
DECLARE _a text; _b text; _key text; _id uuid; _reason text;
BEGIN
  IF (_from_user IS NULL) = (_from_guest IS NULL) OR (_to_user IS NULL) = (_to_guest IS NULL) THEN
    RAISE EXCEPTION 'invalid_participants';
  END IF;
  IF _from_user IS NOT NULL AND _to_user IS NOT NULL THEN
    RETURN QUERY SELECT d.conversation_id, d.can_send, d.reason FROM public.chat_open_dm(_from_user, _to_user) d;
    RETURN;
  END IF;
  IF _from_guest IS NOT NULL AND _from_guest = _to_guest THEN RAISE EXCEPTION 'invalid_participants'; END IF;
  IF NOT (chat_private.settings()).guest_access_enabled THEN RAISE EXCEPTION 'unavailable'; END IF;
  IF _from_guest IS NOT NULL AND NOT chat_private.guest_is_valid(_from_guest) THEN
    RAISE EXCEPTION 'guest_session_invalid';
  END IF;
  IF _from_user IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _from_user) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _to_user IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _to_user) THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;
  _a := coalesce(_from_user::text, 'g' || _from_guest::text);
  _b := coalesce(_to_user::text, 'g' || _to_guest::text);
  _key := CASE WHEN _a < _b THEN _a || ':' || _b ELSE _b || ':' || _a END;

  SELECT c.id INTO _id FROM public.chat_conversations c WHERE c.pair_key = _key;
  IF _id IS NULL THEN
    IF _to_guest IS NOT NULL AND NOT chat_private.guest_is_valid(_to_guest) THEN RAISE EXCEPTION 'guest_left'; END IF;
    IF EXISTS (SELECT 1 FROM public.chat_dm_blocks b
               WHERE b.blocker_user_id IS NOT DISTINCT FROM _from_user AND b.blocker_guest_id IS NOT DISTINCT FROM _from_guest
                 AND b.blocked_user_id IS NOT DISTINCT FROM _to_user AND b.blocked_guest_id IS NOT DISTINCT FROM _to_guest) THEN
      RAISE EXCEPTION 'you_blocked';
    END IF;
    IF EXISTS (SELECT 1 FROM public.chat_dm_blocks b
               WHERE b.blocker_user_id IS NOT DISTINCT FROM _to_user AND b.blocker_guest_id IS NOT DISTINCT FROM _to_guest
                 AND b.blocked_user_id IS NOT DISTINCT FROM _from_user AND b.blocked_guest_id IS NOT DISTINCT FROM _from_guest) THEN
      RAISE EXCEPTION 'unavailable';
    END IF;
    IF _from_user IS NOT NULL AND chat_private.dm_privacy(_from_user) = 'nobody' THEN RAISE EXCEPTION 'dms_closed_by_you'; END IF;
    IF _to_user IS NOT NULL AND chat_private.dm_privacy(_to_user) = 'nobody' THEN RAISE EXCEPTION 'dms_closed'; END IF;
    IF chat_private.is_restricted('ban', _from_user, _from_guest, NULL) THEN RAISE EXCEPTION 'restricted'; END IF;
    PERFORM chat_private.hit_rate_limit('dm_open:' || _a, 'dm_create');
    INSERT INTO public.chat_conversations (pair_key) VALUES (_key)
      ON CONFLICT (pair_key) DO NOTHING RETURNING id INTO _id;
    IF _id IS NULL THEN
      SELECT c.id INTO _id FROM public.chat_conversations c WHERE c.pair_key = _key;
    END IF;
    INSERT INTO public.chat_conversation_members (conversation_id, user_id)
      SELECT _id, u FROM unnest(ARRAY[_from_user, _to_user]) u WHERE u IS NOT NULL
      ON CONFLICT DO NOTHING;
    INSERT INTO public.chat_guest_conversation_members (conversation_id, guest_session_id)
      SELECT _id, g FROM unnest(ARRAY[_from_guest, _to_guest]) g WHERE g IS NOT NULL
      ON CONFLICT DO NOTHING;
  ELSE
    UPDATE public.chat_conversation_members cm SET hidden_at = NULL
    WHERE cm.conversation_id = _id AND cm.user_id = _from_user;
    UPDATE public.chat_guest_conversation_members gm SET hidden_at = NULL
    WHERE gm.conversation_id = _id AND gm.guest_session_id = _from_guest;
  END IF;

  _reason := chat_private.dm_block_reason(_id, _from_user, _from_guest);
  RETURN QUERY SELECT _id, _reason IS NULL, _reason;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_open_dm_any"(_from_user uuid, _from_guest uuid, _to_user uuid, _to_guest uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_open_dm_any"(_from_user uuid, _from_guest uuid, _to_user uuid, _to_guest uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_report(_reporter uuid, _message_id uuid, _target_user uuid, _target_guest uuid, _reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _reporter) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _message_id IS NOT NULL THEN
    IF NOT chat_private.can_read_message(_message_id, _reporter, NULL) THEN RAISE EXCEPTION 'message_not_found'; END IF;
    SELECT sender_user_id, sender_guest_id INTO _target_user, _target_guest
    FROM public.chat_messages WHERE id = _message_id;
  ELSIF (_target_user IS NULL) = (_target_guest IS NULL) THEN
    RAISE EXCEPTION 'invalid_target';
  END IF;
  IF _target_user = _reporter THEN RAISE EXCEPTION 'invalid_target'; END IF;
  PERFORM chat_private.hit_rate_limit('report:' || _reporter::text, 'report');
  BEGIN
    INSERT INTO public.chat_reports (message_id, reported_user_id, reported_guest_id, reporter_user_id, reason)
    VALUES (_message_id, _target_user, _target_guest, _reporter, _reason)
    RETURNING id INTO _id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'already_reported';
  END;
  RETURN _id;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_report"(_reporter uuid, _message_id uuid, _target_user uuid, _target_guest uuid, _reason text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_report"(_reporter uuid, _message_id uuid, _target_user uuid, _target_guest uuid, _reason text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_resolve_guest_session(_token_hash text)
 RETURNS TABLE(id uuid, nickname text, gender text, expires_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE public.chat_guest_sessions g SET last_seen_at = now()
  WHERE g.token_hash = _token_hash AND g.revoked_at IS NULL AND g.expires_at > now()
  RETURNING g.id, g.nickname, g.gender, g.expires_at
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_resolve_guest_session"(_token_hash text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_resolve_guest_session"(_token_hash text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_resolve_report(_actor uuid, _report_id uuid, _status chat_report_status)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT chat_private.is_staff(_actor) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.chat_reports SET status = _status, handled_by = _actor,
    resolved_at = CASE WHEN _status IN ('resolved', 'dismissed') THEN now() ELSE NULL END
  WHERE id = _report_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'report_not_found'; END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_resolve_report"(_actor uuid, _report_id uuid, _status chat_report_status) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_resolve_report"(_actor uuid, _report_id uuid, _status chat_report_status) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_revoke_guest_session(_token_hash text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE public.chat_guest_sessions SET revoked_at = now()
  WHERE token_hash = _token_hash AND revoked_at IS NULL;
  DELETE FROM public.chat_user_presence
  WHERE guest_session_id IN (SELECT id FROM public.chat_guest_sessions WHERE token_hash = _token_hash);
$function$
;

REVOKE ALL ON FUNCTION "public"."chat_revoke_guest_session"(_token_hash text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_revoke_guest_session"(_token_hash text) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_ring_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE _m uuid;
BEGIN
  IF NEW.room_id IS NOT NULL THEN
    PERFORM realtime.send(jsonb_build_object('id', NEW.id, 'seq', NEW.seq, 'op', lower(TG_OP)),
                          'message', 'room:' || NEW.room_id::text, true);
  ELSE
    PERFORM realtime.send(jsonb_build_object('id', NEW.id, 'seq', NEW.seq, 'op', lower(TG_OP)),
                          'message', 'dm:' || NEW.conversation_id::text, true);
    IF TG_OP = 'INSERT' THEN
      FOR _m IN SELECT user_id FROM public.chat_conversation_members
                WHERE conversation_id = NEW.conversation_id
                  AND user_id IS DISTINCT FROM NEW.sender_user_id LOOP
        PERFORM realtime.send(jsonb_build_object('conversation_id', NEW.conversation_id, 'seq', NEW.seq),
                              'dm_unread', 'user:' || _m::text, true);
      END LOOP;
    END IF;
  END IF;
  RETURN NULL;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_ring_message"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_ring_reaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE _msg uuid; _room uuid; _conv uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN _msg := OLD.message_id; ELSE _msg := NEW.message_id; END IF;
  SELECT room_id, conversation_id INTO _room, _conv FROM public.chat_messages WHERE id = _msg;
  IF _room IS NOT NULL THEN
    PERFORM realtime.send(jsonb_build_object('message_id', _msg), 'reaction', 'room:' || _room::text, true);
  ELSIF _conv IS NOT NULL THEN
    PERFORM realtime.send(jsonb_build_object('message_id', _msg), 'reaction', 'dm:' || _conv::text, true);
  END IF;
  RETURN NULL;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_ring_reaction"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_send_message(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _client_message_id uuid, _body text, _reply_to_id uuid DEFAULT NULL::uuid, _attachments jsonb DEFAULT '[]'::jsonb)
 RETURNS chat_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  _name text; _avatar text; _row public.chat_messages; _att jsonb; _meta jsonb;
  _path text; _reason text;
  _atts jsonb := coalesce(_attachments, '[]'::jsonb);
  _has_att boolean;
BEGIN
  IF jsonb_typeof(_atts) <> 'array' THEN RAISE EXCEPTION 'invalid_attachment'; END IF;
  _has_att := jsonb_array_length(_atts) > 0;
  IF (_room_id IS NULL) = (_conversation_id IS NULL) THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'invalid_sender'; END IF;
  IF _client_message_id IS NULL THEN RAISE EXCEPTION 'invalid_client_message_id'; END IF;
  _body := nullif(btrim(coalesce(_body, '')), '');
  IF _body IS NULL AND NOT _has_att THEN RAISE EXCEPTION 'empty_message'; END IF;
  IF char_length(_body) > 2000 THEN RAISE EXCEPTION 'message_too_long'; END IF;
  IF jsonb_array_length(_atts) > 4 THEN RAISE EXCEPTION 'too_many_attachments'; END IF;

  -- Authorise against the sender's CURRENT state first, so an old retry key
  -- never bypasses a revoked session, ban, mute, block or DM privacy.
  IF _guest_id IS NOT NULL THEN
    SELECT nickname INTO _name FROM public.chat_guest_sessions
    WHERE id = _guest_id AND revoked_at IS NULL AND expires_at > now();
    IF _name IS NULL THEN RAISE EXCEPTION 'guest_session_invalid'; END IF;
    IF _has_att THEN RAISE EXCEPTION 'guests_cannot_attach'; END IF;
    IF _conversation_id IS NOT NULL THEN
      _reason := chat_private.dm_block_reason(_conversation_id, NULL::uuid, _guest_id);
      IF _reason = 'not_participant' THEN RAISE EXCEPTION 'forbidden'; END IF;
      IF _reason IS NOT NULL THEN RAISE EXCEPTION '%', _reason; END IF;
    ELSE
      IF NOT chat_private.guest_can_read_room(_room_id, _guest_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
      IF chat_private.is_restricted('mute', NULL, _guest_id, _room_id) THEN RAISE EXCEPTION 'restricted'; END IF;
    END IF;
  ELSE
    SELECT coalesce(display_name, username), avatar_url INTO _name, _avatar
    FROM public.profiles WHERE id = _user_id;
    IF _name IS NULL THEN RAISE EXCEPTION 'profile_missing'; END IF;
    IF _room_id IS NOT NULL THEN
      IF NOT chat_private.can_read_room(_room_id, _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
      IF chat_private.is_restricted('mute', _user_id, NULL, _room_id) THEN RAISE EXCEPTION 'restricted'; END IF;
    ELSE
      _reason := chat_private.dm_block_reason(_conversation_id, _user_id);
      IF _reason = 'not_participant' THEN RAISE EXCEPTION 'forbidden'; END IF;
      IF _reason IS NOT NULL THEN RAISE EXCEPTION '%', _reason; END IF;
    END IF;
  END IF;


  -- Serialise this sender's sends so concurrent retries see each other
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'chat_send:' || coalesce(_user_id::text, 'g' || _guest_id::text), 0));

  -- Idempotent retry (already authorised above): return the stored row
  SELECT * INTO _row FROM public.chat_messages m
  WHERE m.client_message_id = _client_message_id
    AND ((_user_id IS NOT NULL AND m.sender_user_id = _user_id)
      OR (_guest_id IS NOT NULL AND m.sender_guest_id = _guest_id));
  IF FOUND THEN
    IF _row.room_id IS DISTINCT FROM _room_id OR _row.conversation_id IS DISTINCT FROM _conversation_id THEN
      RAISE EXCEPTION 'idempotency_key_reused';
    END IF;
    RETURN _row;
  END IF;


  IF _reply_to_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.chat_messages
    WHERE id = _reply_to_id
      AND room_id IS NOT DISTINCT FROM _room_id
      AND conversation_id IS NOT DISTINCT FROM _conversation_id) THEN
    RAISE EXCEPTION 'invalid_reply';
  END IF;

  -- Validate every attachment before writing anything
  FOR _att IN SELECT * FROM jsonb_array_elements(_atts) LOOP
    _path := _att ->> 'storage_path';
    IF _path IS NULL OR _path !~ ('^u/' || _user_id::text || '/[0-9a-f-]{36}\.(png|jpg|webp|gif)$') THEN
      RAISE EXCEPTION 'invalid_attachment_path';
    END IF;
    SELECT o.metadata INTO _meta FROM storage.objects o
    WHERE o.bucket_id = 'chat-attachments' AND o.name = _path;
    IF NOT FOUND THEN RAISE EXCEPTION 'attachment_not_uploaded'; END IF;
    IF coalesce(_meta ->> 'mimetype', '') NOT IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')
       OR coalesce((_meta ->> 'size')::bigint, 0) NOT BETWEEN 1 AND 5242880 THEN
      RAISE EXCEPTION 'invalid_attachment';
    END IF;
    IF EXISTS (SELECT 1 FROM public.chat_attachments WHERE storage_path = _path) THEN
      RAISE EXCEPTION 'attachment_already_used';
    END IF;
  END LOOP;

  INSERT INTO public.chat_messages (room_id, conversation_id, sender_user_id, sender_guest_id,
    sender_name, sender_avatar_url, client_message_id, kind, body, reply_to_id)
  VALUES (_room_id, _conversation_id, _user_id, _guest_id, left(_name, 40), _avatar,
    _client_message_id, CASE WHEN _has_att THEN 'image' ELSE 'text' END, _body, _reply_to_id)
  RETURNING * INTO _row;

  FOR _att IN SELECT * FROM jsonb_array_elements(_atts) LOOP
    SELECT o.metadata INTO _meta FROM storage.objects o
    WHERE o.bucket_id = 'chat-attachments' AND o.name = _att ->> 'storage_path';
    INSERT INTO public.chat_attachments (message_id, uploader_id, storage_path, mime_type, size_bytes, width, height)
    VALUES (_row.id, _user_id, _att ->> 'storage_path', _meta ->> 'mimetype', (_meta ->> 'size')::int,
            nullif(_att ->> 'width', '')::int, nullif(_att ->> 'height', '')::int);
  END LOOP;

  IF _conversation_id IS NOT NULL THEN
    UPDATE public.chat_conversations SET last_message_at = _row.created_at WHERE id = _conversation_id;
    UPDATE public.chat_conversation_members SET hidden_at = NULL WHERE conversation_id = _conversation_id;
    UPDATE public.chat_guest_conversation_members SET hidden_at = NULL WHERE conversation_id = _conversation_id;
  END IF;
  RETURN _row;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_send_message"(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _client_message_id uuid, _body text, _reply_to_id uuid, _attachments jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_send_message"(_room_id uuid, _conversation_id uuid, _user_id uuid, _guest_id uuid, _client_message_id uuid, _body text, _reply_to_id uuid, _attachments jsonb) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_set_block(_user_id uuid, _target uuid, _blocked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF _user_id IS NULL OR _target IS NULL OR _user_id = _target THEN RAISE EXCEPTION 'invalid_target'; END IF;
  IF _blocked THEN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _target) THEN RAISE EXCEPTION 'user_not_found'; END IF;
    INSERT INTO public.chat_user_blocks (blocker_id, blocked_id) VALUES (_user_id, _target) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.chat_user_blocks WHERE blocker_id = _user_id AND blocked_id = _target;
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_set_block"(_user_id uuid, _target uuid, _blocked boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_set_block"(_user_id uuid, _target uuid, _blocked boolean) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_set_conversation_closed(_conversation_id uuid, _user_id uuid, _guest_id uuid, _closed boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _n int;
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _user_id IS NOT NULL THEN
    UPDATE public.chat_conversation_members cm
      SET hidden_at = CASE WHEN _closed THEN coalesce(cm.hidden_at, now()) ELSE NULL END
      WHERE cm.conversation_id = _conversation_id AND cm.user_id = _user_id;
  ELSE
    IF NOT chat_private.guest_is_valid(_guest_id) THEN RAISE EXCEPTION 'guest_session_invalid'; END IF;
    UPDATE public.chat_guest_conversation_members gm
      SET hidden_at = CASE WHEN _closed THEN coalesce(gm.hidden_at, now()) ELSE NULL END
      WHERE gm.conversation_id = _conversation_id AND gm.guest_session_id = _guest_id;
  END IF;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 0 THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN true;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_set_conversation_closed"(_conversation_id uuid, _user_id uuid, _guest_id uuid, _closed boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_set_conversation_closed"(_conversation_id uuid, _user_id uuid, _guest_id uuid, _closed boolean) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_set_dm_block(_user_id uuid, _guest_id uuid, _target_user uuid, _target_guest uuid, _blocked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF (_user_id IS NULL) = (_guest_id IS NULL) OR (_target_user IS NULL) = (_target_guest IS NULL) THEN
    RAISE EXCEPTION 'invalid_target';
  END IF;
  IF _user_id IS NOT NULL AND _target_user IS NOT NULL THEN
    PERFORM public.chat_set_block(_user_id, _target_user, _blocked);
    RETURN;
  END IF;
  IF _guest_id IS NOT NULL AND (_guest_id = _target_guest OR NOT chat_private.guest_is_valid(_guest_id)) THEN
    RAISE EXCEPTION 'invalid_target';
  END IF;
  IF _blocked THEN
    IF _target_user IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _target_user) THEN
      RAISE EXCEPTION 'user_not_found';
    END IF;
    IF _target_guest IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.chat_guest_sessions WHERE id = _target_guest) THEN
      RAISE EXCEPTION 'user_not_found';
    END IF;
    INSERT INTO public.chat_dm_blocks (blocker_user_id, blocker_guest_id, blocked_user_id, blocked_guest_id)
    VALUES (_user_id, _guest_id, _target_user, _target_guest) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.chat_dm_blocks b
    WHERE b.blocker_user_id IS NOT DISTINCT FROM _user_id AND b.blocker_guest_id IS NOT DISTINCT FROM _guest_id
      AND b.blocked_user_id IS NOT DISTINCT FROM _target_user AND b.blocked_guest_id IS NOT DISTINCT FROM _target_guest;
  END IF;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_set_dm_block"(_user_id uuid, _guest_id uuid, _target_user uuid, _target_guest uuid, _blocked boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_set_dm_block"(_user_id uuid, _guest_id uuid, _target_user uuid, _target_guest uuid, _blocked boolean) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_set_dm_privacy(_user_id uuid, _value chat_dm_privacy)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'profile_missing'; END IF;
  -- Admins may hide the "nobody" option for new choices; existing choices stay honoured.
  IF _value = 'nobody' AND NOT (chat_private.settings()).dm_allow_nobody_option
     AND chat_private.dm_privacy(_user_id) <> 'nobody' THEN
    RAISE EXCEPTION 'option_disabled';
  END IF;
  INSERT INTO public.chat_user_settings (user_id, dm_privacy) VALUES (_user_id, _value)
  ON CONFLICT (user_id) DO UPDATE SET dm_privacy = EXCLUDED.dm_privacy;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_set_dm_privacy"(_user_id uuid, _value chat_dm_privacy) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_set_dm_privacy"(_user_id uuid, _value chat_dm_privacy) TO "service_role";

CREATE OR REPLACE FUNCTION public.chat_toggle_reaction(_user_id uuid, _message_id uuid, _emoji text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _m public.chat_messages; _reason text;
BEGIN
  SELECT * INTO _m FROM public.chat_messages WHERE id = _message_id;
  IF NOT FOUND OR _m.deleted_at IS NOT NULL OR NOT chat_private.can_read_message(_message_id, _user_id, NULL) THEN
    RAISE EXCEPTION 'message_not_found';
  END IF;
  IF _m.conversation_id IS NOT NULL THEN
    _reason := chat_private.dm_block_reason(_m.conversation_id, _user_id);
    IF _reason IS NOT NULL THEN RAISE EXCEPTION '%', _reason; END IF;
  ELSIF chat_private.is_restricted('mute', _user_id, NULL, _m.room_id) THEN
    RAISE EXCEPTION 'restricted';
  END IF;
  DELETE FROM public.chat_message_reactions WHERE message_id = _message_id AND user_id = _user_id AND emoji = _emoji;
  IF FOUND THEN RETURN false; END IF;
  PERFORM chat_private.hit_rate_limit('react:' || _user_id::text, 'reaction');
  INSERT INTO public.chat_message_reactions (message_id, user_id, emoji) VALUES (_message_id, _user_id, _emoji);
  RETURN true;
END $function$
;

REVOKE ALL ON FUNCTION "public"."chat_toggle_reaction"(_user_id uuid, _message_id uuid, _emoji text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."chat_toggle_reaction"(_user_id uuid, _message_id uuid, _emoji text) TO "service_role";

CREATE OR REPLACE FUNCTION public.current_user_has_role(_role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT chat_private.has_role((select auth.uid()), _role)
$function$
;

REVOKE ALL ON FUNCTION "public"."current_user_has_role"(_role app_role) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."current_user_has_role"(_role app_role) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."current_user_has_role"(_role app_role) TO "service_role";

CREATE OR REPLACE FUNCTION public.dashboard_claim_guest_visibility(_user_id uuid, _guest_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF _user_id IS NULL OR _guest_id IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT chat_private.guest_is_valid(_guest_id) THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('dashboard_claim:' || _user_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.dashboard_visibility WHERE user_id = _user_id) THEN RETURN false; END IF;
  UPDATE public.dashboard_visibility SET user_id = _user_id, guest_session_id = NULL
  WHERE guest_session_id = _guest_id;
  RETURN FOUND;
EXCEPTION WHEN unique_violation THEN
  RETURN false;
END $function$
;

REVOKE ALL ON FUNCTION "public"."dashboard_claim_guest_visibility"(_user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."dashboard_claim_guest_visibility"(_user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.dashboard_get_visibility(_user_id uuid, _guest_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce(
    (SELECT jsonb_build_object('group', d.group_visible, 'radio', d.radio_visible,
        'competition', d.competition_visible, 'highlights', d.highlights_visible,
        'community', d.community_visible)
     FROM public.dashboard_visibility d
     WHERE num_nonnulls(_user_id, _guest_id) = 1
       AND ((_user_id IS NOT NULL AND d.user_id = _user_id)
         OR (_guest_id IS NOT NULL AND d.guest_session_id = _guest_id))),
    jsonb_build_object('group', true, 'radio', true, 'competition', true, 'highlights', true, 'community', true));
$function$
;

REVOKE ALL ON FUNCTION "public"."dashboard_get_visibility"(_user_id uuid, _guest_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."dashboard_get_visibility"(_user_id uuid, _guest_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.dashboard_set_visibility(_user_id uuid, _guest_id uuid, _changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE k text; r public.dashboard_visibility;
  _g boolean; _r boolean; _c boolean; _h boolean; _m boolean;
BEGIN
  -- Guests may view the dashboard but never change saved choices.
  IF _guest_id IS NOT NULL THEN RAISE EXCEPTION 'guests_read_only'; END IF;
  IF _user_id IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _changes IS NULL OR jsonb_typeof(_changes) <> 'object' THEN RAISE EXCEPTION 'invalid_changes'; END IF;
  FOR k IN SELECT jsonb_object_keys(_changes) LOOP
    IF k NOT IN ('group', 'radio', 'competition', 'highlights', 'community')
       OR jsonb_typeof(_changes -> k) <> 'boolean' THEN
      RAISE EXCEPTION 'invalid_changes';
    END IF;
  END LOOP;
  _g := (_changes ->> 'group')::boolean; _r := (_changes ->> 'radio')::boolean;
  _c := (_changes ->> 'competition')::boolean; _h := (_changes ->> 'highlights')::boolean;
  _m := (_changes ->> 'community')::boolean;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.dashboard_visibility AS d
    (user_id, group_visible, radio_visible, competition_visible, highlights_visible, community_visible)
  VALUES (_user_id, coalesce(_g, true), coalesce(_r, true), coalesce(_c, true), coalesce(_h, true), coalesce(_m, true))
  ON CONFLICT (user_id) WHERE user_id IS NOT NULL DO UPDATE SET
    group_visible = coalesce(_g, d.group_visible),
    radio_visible = coalesce(_r, d.radio_visible),
    competition_visible = coalesce(_c, d.competition_visible),
    highlights_visible = coalesce(_h, d.highlights_visible),
    community_visible = coalesce(_m, d.community_visible)
  RETURNING d.* INTO r;
  RETURN jsonb_build_object('group', r.group_visible, 'radio', r.radio_visible,
    'competition', r.competition_visible, 'highlights', r.highlights_visible, 'community', r.community_visible);
END $function$
;

REVOKE ALL ON FUNCTION "public"."dashboard_set_visibility"(_user_id uuid, _guest_id uuid, _changes jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."dashboard_set_visibility"(_user_id uuid, _guest_id uuid, _changes jsonb) TO "service_role";

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(coalesce(
      nullif(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
      'Yaarzo user'
    ), 40)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $function$
;

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_award_badges(_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _entries int;_poems int;_firsts int;_best int;_fav boolean;
BEGIN
 SELECT count(*),count(*) FILTER(WHERE s.entry_type='poetry') INTO _entries,_poems FROM public.social_entries e JOIN public.social_entry_owners o ON o.entry_id=e.id JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' LEFT JOIN public.social_competition_settings s ON s.competition_id=c.id WHERE o.user_id=_user AND e.author_id=o.user_id AND e.status='published';
 SELECT count(*) INTO _firsts FROM public.social_competition_results WHERE user_id=_user AND place=1;
 SELECT best_streak INTO _best FROM public.social_competition_streak(_user);
 _fav:=EXISTS(SELECT 1 FROM public.social_entries e JOIN public.social_entry_owners o ON o.entry_id=e.id JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE o.user_id=_user AND e.author_id=o.user_id AND e.status='published' AND (SELECT count(*) FROM public.social_interactions i WHERE i.entry_id=e.id AND i.kind='like' AND i.user_id<>_user)>=10);
 INSERT INTO public.social_user_badges(user_id,badge)
  SELECT _user,b FROM (VALUES('first-entry',_entries>=1),('rising-creator',_entries>=3),('poetry-master',_poems>=5),('competition-champion',_firsts>=1),('three-time-winner',_firsts>=3),('seven-day-streak',_best>=7),('community-favourite',_fav)) v(b,ok) WHERE ok AND NOT EXISTS(SELECT 1 FROM public.social_user_badges h WHERE h.user_id=_user AND h.badge=v.b)
  ON CONFLICT DO NOTHING;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_award_badges"(_user uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_caller_banned()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN RETURN auth.uid() IS NULL OR chat_private.is_restricted('ban',auth.uid(),NULL,NULL) IS NOT FALSE;END$function$
;

REVOKE ALL ON FUNCTION "public"."social_caller_banned"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_caller_banned"() TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_caller_banned"() TO "service_role";

CREATE OR REPLACE FUNCTION public.social_can_read_entry(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE _current uuid:=_id;_seen uuid[]:='{}';_parent uuid;_depth int:=0;BEGIN
 IF _id IS NULL OR public.social_caller_banned() THEN RETURN false;END IF;
 LOOP
  IF _current=ANY(_seen) OR _depth>16 THEN RETURN false;END IF;
  IF NOT public.social_entry_self_visible(_current) THEN RETURN false;END IF;
  SELECT parent_id INTO _parent FROM public.social_entries WHERE id=_current;
  IF _parent IS NULL THEN RETURN true;END IF;
  _seen:=_seen||_current;_current:=_parent;_depth:=_depth+1;
 END LOOP;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_can_read_entry"(_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_can_read_entry"(_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_can_read_entry"(_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_community_members(_community_id uuid, _page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$DECLARE _rows jsonb;BEGIN
 IF auth.uid() IS NULL OR _community_id IS NULL OR _page IS NULL OR _page<0 OR _page>10000 OR public.social_caller_banned() OR NOT public.social_can_read_entry(_community_id) OR NOT public.social_is_community_member(_community_id) THEN RAISE EXCEPTION 'members_unavailable';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('userId',t.user_id,'name',t.display_name,'role',t.role) ORDER BY t.rank,t.display_name,t.user_id),'[]') INTO _rows FROM(
  SELECT m.user_id,p.display_name,CASE WHEN o.user_id IS NOT NULL THEN 'owner' WHEN r.user_id IS NOT NULL THEN 'moderator' ELSE 'member' END AS role,CASE WHEN o.user_id IS NOT NULL THEN 0 WHEN r.user_id IS NOT NULL THEN 1 ELSE 2 END AS rank
  FROM public.social_interactions m JOIN public.profiles p ON p.id=m.user_id
  LEFT JOIN public.social_entry_owners o ON o.entry_id=m.entry_id AND o.user_id=m.user_id
  LEFT JOIN public.social_community_roles r ON r.community_id=m.entry_id AND r.user_id=m.user_id
  WHERE m.entry_id=_community_id AND m.kind='member'
  ORDER BY rank,p.display_name,m.user_id OFFSET _page*30 LIMIT 31)t;
 RETURN jsonb_build_object('members',CASE WHEN jsonb_array_length(_rows)>30 THEN _rows-30 ELSE _rows END,'more',jsonb_array_length(_rows)>30);END$function$
;

REVOKE ALL ON FUNCTION "public"."social_community_members"(_community_id uuid, _page integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_community_members"(_community_id uuid, _page integer) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_community_members"(_community_id uuid, _page integer) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_competition_configure(_competition uuid, _settings jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid:=auth.uid();_o public.social_competition_settings;_k text;_v jsonb;_had boolean;
BEGIN
 IF _uid IS NULL OR public.current_user_has_role('admin') IS NOT TRUE THEN RAISE EXCEPTION 'forbidden';END IF;
 IF _competition IS NULL OR jsonb_typeof(_settings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid_payload';END IF;
 FOR _k,_v IN SELECT * FROM jsonb_each(_settings) LOOP
  IF _k IN('entryType','resultMode','rules') THEN IF jsonb_typeof(_v)<>'string' THEN RAISE EXCEPTION 'invalid_payload';END IF;
  ELSIF _k='featured' THEN IF jsonb_typeof(_v)<>'boolean' THEN RAISE EXCEPTION 'invalid_payload';END IF;
  ELSIF _k IN('maxParticipants','winnerCount','entryXp','firstXp','secondXp','thirdXp','likesMissionXp') THEN
   IF NOT (jsonb_typeof(_v)='number' AND _v::text ~ '^[0-9]{1,9}$') AND NOT (_k='maxParticipants' AND jsonb_typeof(_v)='null') THEN RAISE EXCEPTION 'invalid_payload';END IF;
  ELSE RAISE EXCEPTION 'invalid_payload';END IF;
 END LOOP;
 IF _settings ? 'entryType' AND _settings->>'entryType' NOT IN('text','poetry') THEN RAISE EXCEPTION 'unsupported_entry_type';END IF;
 IF _settings ? 'resultMode' AND _settings->>'resultMode' NOT IN('votes','manual') THEN RAISE EXCEPTION 'invalid_settings';END IF;
 PERFORM 1 FROM public.social_entries WHERE id=_competition AND kind='competition' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'content_not_found';END IF;
 SELECT * INTO _o FROM public.social_competition_settings WHERE competition_id=_competition;
 _had:=FOUND;
 IF NOT _had THEN SELECT (jsonb_populate_record(NULL::public.social_competition_settings,jsonb_build_object('competition_id',_competition,'entry_type','text','result_mode','votes','rules','','winner_count',3,'entry_xp',250,'first_xp',5000,'second_xp',3000,'third_xp',2000,'likes_mission_xp',300,'featured',false))).* INTO _o;END IF;
 IF _settings ? 'entryType' THEN _o.entry_type:=_settings->>'entryType';END IF;
 IF _settings ? 'resultMode' THEN _o.result_mode:=_settings->>'resultMode';END IF;
 IF _settings ? 'rules' THEN _o.rules:=_settings->>'rules';END IF;
 IF _settings ? 'maxParticipants' THEN _o.max_participants:=(_settings->>'maxParticipants')::int;END IF;
 IF _settings ? 'winnerCount' THEN _o.winner_count:=(_settings->>'winnerCount')::int;END IF;
 IF _settings ? 'entryXp' THEN _o.entry_xp:=(_settings->>'entryXp')::int;END IF;
 IF _settings ? 'firstXp' THEN _o.first_xp:=(_settings->>'firstXp')::int;END IF;
 IF _settings ? 'secondXp' THEN _o.second_xp:=(_settings->>'secondXp')::int;END IF;
 IF _settings ? 'thirdXp' THEN _o.third_xp:=(_settings->>'thirdXp')::int;END IF;
 IF _settings ? 'likesMissionXp' THEN _o.likes_mission_xp:=(_settings->>'likesMissionXp')::int;END IF;
 IF _settings ? 'featured' THEN _o.featured:=(_settings->>'featured')::boolean;END IF;
 BEGIN
  IF _had THEN
   UPDATE public.social_competition_settings SET entry_type=_o.entry_type,result_mode=_o.result_mode,rules=_o.rules,max_participants=_o.max_participants,winner_count=_o.winner_count,entry_xp=_o.entry_xp,first_xp=_o.first_xp,second_xp=_o.second_xp,third_xp=_o.third_xp,likes_mission_xp=_o.likes_mission_xp,featured=_o.featured,updated_at=now(),updated_by=_uid WHERE competition_id=_competition;
  ELSE
   INSERT INTO public.social_competition_settings(competition_id,entry_type,result_mode,rules,max_participants,winner_count,entry_xp,first_xp,second_xp,third_xp,likes_mission_xp,featured,updated_by) VALUES(_competition,_o.entry_type,_o.result_mode,_o.rules,_o.max_participants,_o.winner_count,_o.entry_xp,_o.first_xp,_o.second_xp,_o.third_xp,_o.likes_mission_xp,_o.featured,_uid);
  END IF;
 EXCEPTION WHEN check_violation THEN RAISE EXCEPTION 'invalid_settings';END;
 INSERT INTO public.social_audit(actor_id,action,target_id,details) VALUES(_uid,'competition-configure',_competition,jsonb_build_object('keys',(SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(_settings) k)));
 RETURN jsonb_build_object('saved',true);
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_configure"(_competition uuid, _settings jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_competition_configure"(_competition uuid, _settings jsonb) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_competition_configure"(_competition uuid, _settings jsonb) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_competition_finalize(_competition uuid, _first uuid, _second uuid DEFAULT NULL::uuid, _third uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid:=auth.uid();_c public.social_entries;_s public.social_competition_settings;_picks uuid[];_place int;_owner uuid;_first_owner uuid;
BEGIN
 IF _uid IS NULL OR public.current_user_has_role('admin') IS NOT TRUE THEN RAISE EXCEPTION 'forbidden';END IF;
 SELECT * INTO _c FROM public.social_entries WHERE id=_competition AND kind='competition' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'content_not_found';END IF;
 IF _c.status NOT IN('published','closed') OR _c.ends_at IS NULL OR now()<_c.ends_at OR _c.winner_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=_competition) THEN RAISE EXCEPTION 'results_unavailable';END IF;
 SELECT * INTO _s FROM public.social_competition_settings WHERE competition_id=_competition;
 IF _s.result_mode IS DISTINCT FROM 'manual' THEN RAISE EXCEPTION 'automatic_results_required';END IF;
 IF _first IS NULL OR (_second IS NULL AND _third IS NOT NULL) THEN RAISE EXCEPTION 'invalid_winners';END IF;
 _picks:=array_remove(ARRAY[_first,_second,_third],NULL);
 IF cardinality(_picks)>_s.winner_count OR (SELECT count(DISTINCT p) FROM unnest(_picks) p)<>cardinality(_picks) THEN RAISE EXCEPTION 'invalid_winners';END IF;
 FOR _place IN 1..cardinality(_picks) LOOP
  _owner:=NULL;
  SELECT o.user_id INTO _owner FROM public.social_entries e JOIN public.social_entry_owners o ON o.entry_id=e.id WHERE e.id=_picks[_place] AND e.parent_id=_competition AND e.kind='post' AND e.status='published' AND e.author_id=o.user_id;
  IF _owner IS NULL OR EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=_competition AND user_id=_owner) THEN RAISE EXCEPTION 'invalid_winners';END IF;
  PERFORM public.social_competition_record_place(_competition,_place,_picks[_place],_owner,CASE _place WHEN 1 THEN _s.first_xp WHEN 2 THEN _s.second_xp ELSE _s.third_xp END,'manual',_uid,true);
  IF _place=1 THEN _first_owner:=_owner;END IF;
 END LOOP;
 UPDATE public.social_entries SET winner_id=_first_owner,status='closed' WHERE id=_competition;
 INSERT INTO public.social_audit(actor_id,action,target_id,details) VALUES(_uid,'competition-finalize',_competition,jsonb_build_object('places',cardinality(_picks)));
 RETURN jsonb_build_object('saved',true,'places',cardinality(_picks));
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_finalize"(_competition uuid, _first uuid, _second uuid, _third uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_competition_finalize"(_competition uuid, _first uuid, _second uuid, _third uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_competition_finalize"(_competition uuid, _first uuid, _second uuid, _third uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_competition_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF NEW.winner_id IS DISTINCT FROM OLD.winner_id THEN
  IF OLD.winner_id IS NOT NULL OR NEW.winner_id IS NULL THEN RAISE EXCEPTION 'results_unavailable';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.social_entries s WHERE s.parent_id=NEW.id AND s.status='published' AND s.author_id=NEW.winner_id) THEN RAISE EXCEPTION 'invalid_winners';END IF;
  IF (SELECT result_mode FROM public.social_competition_settings WHERE competition_id=NEW.id)='manual' AND NOT EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=NEW.id) THEN RAISE EXCEPTION 'manual_results_required';END IF;
 END IF;
 IF (NEW.starts_at,NEW.ends_at,NEW.community_id) IS DISTINCT FROM (OLD.starts_at,OLD.ends_at,OLD.community_id) AND EXISTS(SELECT 1 FROM public.social_entries WHERE parent_id=NEW.id) THEN RAISE EXCEPTION 'competition_has_submissions';END IF;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_maintenance_check()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _locked boolean;
BEGIN
 SELECT locked INTO _locked FROM public.social_competition_maintenance WHERE id FOR SHARE;
 IF _locked IS DISTINCT FROM false THEN RAISE EXCEPTION 'competition_maintenance';END IF;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_maintenance_check"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_maintenance_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 PERFORM public.social_competition_maintenance_check();
 IF TG_LEVEL='STATEMENT' THEN RETURN NULL;END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_maintenance_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_on_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _e public.social_entries;_xp int;
BEGIN
 SELECT e.* INTO _e FROM public.social_entries e JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE e.id=NEW.entry_id;
 IF NOT FOUND THEN RETURN NEW;END IF;
 IF _e.kind<>'post' OR _e.author_id IS NULL OR _e.author_id<>NEW.user_id THEN RAISE EXCEPTION 'invalid_submission_owner';END IF;
 IF _e.status<>'published' THEN RAISE EXCEPTION 'submission_not_published';END IF;
 _xp:=coalesce((SELECT entry_xp FROM public.social_competition_settings WHERE competition_id=_e.parent_id),0);
 IF _xp>0 THEN
  INSERT INTO public.social_ledger(user_id,actor_id,amount,currency,reason,request_id,event_key)
   VALUES(NEW.user_id,NEW.user_id,_xp,'xp','Competition entry accepted · competition '||_e.parent_id,gen_random_uuid(),'competition_entry:'||_e.parent_id||':'||NEW.user_id)
   ON CONFLICT(event_key) DO NOTHING;
 END IF;
 PERFORM public.social_award_badges(NEW.user_id);
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_on_entry"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_on_like()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _owner uuid;_competition uuid;_xp int;
BEGIN
 IF NEW.kind<>'like' THEN RETURN NEW;END IF;
 SELECT o.user_id,c.id INTO _owner,_competition FROM public.social_entries e JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' JOIN public.social_entry_owners o ON o.entry_id=e.id AND o.user_id=e.author_id WHERE e.id=NEW.entry_id AND e.status='published';
 IF _owner IS NULL OR (SELECT count(*) FROM public.social_interactions WHERE entry_id=NEW.entry_id AND kind='like' AND user_id<>_owner)<10 THEN RETURN NEW;END IF;
 _xp:=coalesce((SELECT likes_mission_xp FROM public.social_competition_settings WHERE competition_id=_competition),0);
 IF _xp>0 THEN
  INSERT INTO public.social_ledger(user_id,actor_id,amount,currency,reason,request_id,event_key) VALUES(_owner,_owner,_xp,'xp','Mission: 10 likes on a competition entry · competition '||_competition,gen_random_uuid(),'competition_likes10:'||_owner) ON CONFLICT(event_key) DO NOTHING;
 END IF;
 PERFORM public.social_award_badges(_owner);
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_on_like"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_on_result()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _s public.social_competition_settings;_r record;_place int:=0;_count int;_top uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=NEW.id) THEN RETURN NEW;END IF;
 SELECT * INTO _s FROM public.social_competition_settings WHERE competition_id=NEW.id;
 _count:=coalesce(_s.winner_count,1);
 SELECT s.author_id INTO _top FROM public.social_entries s LEFT JOIN public.social_interactions v ON v.entry_id=s.id AND v.kind='vote' WHERE s.parent_id=NEW.id AND s.status='published' GROUP BY s.id,s.author_id,s.created_at ORDER BY count(v.id) DESC,s.created_at,s.id LIMIT 1;
 IF _top IS DISTINCT FROM NEW.winner_id THEN _count:=1;END IF;
 FOR _r IN SELECT s.id,s.author_id FROM public.social_entries s LEFT JOIN public.social_interactions v ON v.entry_id=s.id AND v.kind='vote' WHERE s.parent_id=NEW.id AND s.status='published' AND s.author_id IS NOT NULL AND (_count>1 OR s.author_id=NEW.winner_id) GROUP BY s.id,s.author_id,s.created_at ORDER BY count(v.id) DESC,s.created_at,s.id LIMIT _count LOOP
  _place:=_place+1;
  PERFORM public.social_competition_record_place(NEW.id,_place,_r.id,_r.author_id,CASE WHEN _s.competition_id IS NULL THEN 0 WHEN _place=1 THEN _s.first_xp WHEN _place=2 THEN _s.second_xp ELSE _s.third_xp END,'votes',auth.uid(),_place>1);
 END LOOP;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_on_result"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_owner_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _e public.social_entries;_competition uuid;
BEGIN
 IF TG_OP='TRUNCATE' THEN
  IF EXISTS(SELECT 1 FROM public.social_entry_owners o JOIN public.social_entries e ON e.id=o.entry_id JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition') THEN RAISE EXCEPTION 'submission_owner_locked';END IF;
  RETURN NULL;
 END IF;
 IF TG_OP='DELETE' THEN
  IF EXISTS(SELECT 1 FROM public.social_entries e JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE e.id=OLD.entry_id) THEN RAISE EXCEPTION 'submission_owner_locked';END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.entry_id=OLD.entry_id AND NEW.user_id=OLD.user_id THEN RETURN NEW;END IF;
  IF EXISTS(SELECT 1 FROM public.social_entries e JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE e.id=OLD.entry_id) THEN RAISE EXCEPTION 'submission_owner_locked';END IF;
 END IF;
 SELECT c.id INTO _competition FROM public.social_entries e JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE e.id=NEW.entry_id;
 IF _competition IS NULL THEN RETURN NEW;END IF;
 PERFORM 1 FROM public.social_entries WHERE id=_competition FOR UPDATE;
 SELECT * INTO _e FROM public.social_entries WHERE id=NEW.entry_id;
 IF _e.kind<>'post' OR _e.author_id IS NULL OR _e.author_id<>NEW.user_id THEN RAISE EXCEPTION 'invalid_submission_owner';END IF;
 IF _e.status<>'published' THEN RAISE EXCEPTION 'submission_not_published';END IF;
 IF EXISTS(SELECT 1 FROM public.social_entries x LEFT JOIN public.social_entry_owners o ON o.entry_id=x.id WHERE x.parent_id=_competition AND x.id<>_e.id AND (x.author_id=NEW.user_id OR o.user_id=NEW.user_id)) THEN RAISE EXCEPTION 'submission_unavailable';END IF;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_owner_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_progress()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid:=auth.uid();_joined uuid[];_wins int;_cur int;_best int;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized';END IF;
 SELECT coalesce(array_agg(DISTINCT e.parent_id),'{}') INTO _joined FROM public.social_entries e JOIN public.social_entry_owners o ON o.entry_id=e.id JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE o.user_id=_uid;
 SELECT count(*) INTO _wins FROM public.social_competition_results WHERE user_id=_uid AND place=1;
 SELECT current_streak,best_streak INTO _cur,_best FROM public.social_competition_streak(_uid);
 RETURN jsonb_build_object(
  'participated',to_jsonb(_joined),'participations',cardinality(_joined),'wins',_wins,'streak',_cur,'bestStreak',_best,
  'badges',coalesce((SELECT jsonb_agg(jsonb_build_object('badge',badge,'earnedAt',earned_at) ORDER BY earned_at,badge) FROM public.social_user_badges WHERE user_id=_uid),'[]'),
  'missions',jsonb_build_object('entry',cardinality(_joined)>=1,'threeEntries',least(cardinality(_joined),3),'likes10',EXISTS(SELECT 1 FROM public.social_user_badges WHERE user_id=_uid AND badge='community-favourite'),'firstWin',_wins>=1),
  'settings',coalesce((SELECT jsonb_agg(jsonb_build_object('competitionId',s.competition_id,'entryType',s.entry_type,'resultMode',s.result_mode,'rules',s.rules,'maxParticipants',s.max_participants,'winnerCount',s.winner_count,'entryXp',s.entry_xp,'firstXp',s.first_xp,'secondXp',s.second_xp,'thirdXp',s.third_xp,'likesMissionXp',s.likes_mission_xp,'featured',s.featured,'participants',(SELECT count(*) FROM public.social_entries e WHERE e.parent_id=s.competition_id))) FROM public.social_competition_settings s WHERE public.social_can_read_entry(s.competition_id)),'[]'),
  'results',coalesce((SELECT jsonb_agg(jsonb_build_object('competitionId',r.competition_id,'place',r.place,'submissionId',r.submission_id,'userId',r.user_id,'name',(SELECT e.author_name FROM public.social_entries e WHERE e.id=r.submission_id),'xp',r.awarded_xp,'method',r.method) ORDER BY r.finalized_at DESC,r.place) FROM public.social_competition_results r WHERE public.social_can_read_entry(r.competition_id)),'[]'));
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_progress"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_competition_progress"() TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_competition_progress"() TO "service_role";

CREATE OR REPLACE FUNCTION public.social_competition_record_place(_competition uuid, _place integer, _submission uuid, _owner uuid, _xp integer, _method text, _actor uuid, _notify boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 INSERT INTO public.social_competition_results(competition_id,place,submission_id,user_id,awarded_xp,method,finalized_by) VALUES(_competition,_place,_submission,_owner,_xp,_method,_actor);
 IF _xp>0 THEN INSERT INTO public.social_ledger(user_id,actor_id,amount,currency,reason,request_id,event_key) VALUES(_owner,coalesce(_actor,_owner),_xp,'xp','Competition result: place '||_place||' · competition '||_competition,gen_random_uuid(),'competition_win:'||_competition||':'||_place);END IF;
 IF _notify THEN INSERT INTO public.social_notifications(user_id,title,body,link) VALUES(_owner,'Competition result','Your entry placed #'||_place||'.','/social/competitions?entry='||_competition);END IF;
 PERFORM public.social_award_badges(_owner);
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_record_place"(_competition uuid, _place integer, _submission uuid, _owner uuid, _xp integer, _method text, _actor uuid, _notify boolean) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_settings_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _c public.social_entries;_id uuid;_started boolean;
BEGIN
 IF TG_OP='DELETE' THEN _id:=OLD.competition_id;ELSE _id:=NEW.competition_id;END IF;
 SELECT * INTO _c FROM public.social_entries WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN IF TG_OP='DELETE' THEN RETURN OLD;END IF;RAISE EXCEPTION 'content_not_found';END IF;
 IF TG_OP<>'DELETE' AND _c.kind<>'competition' THEN RAISE EXCEPTION 'content_not_found';END IF;
 IF TG_OP='UPDATE' AND NEW.competition_id<>OLD.competition_id THEN RAISE EXCEPTION 'settings_locked';END IF;
 IF _c.winner_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=_id) THEN RAISE EXCEPTION 'settled_content';END IF;
 _started:=EXISTS(SELECT 1 FROM public.social_entries WHERE parent_id=_id);
 IF NOT _started AND _c.status<>'closed' THEN IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;END IF;
 IF TG_OP IN('INSERT','DELETE') THEN RAISE EXCEPTION 'settings_locked';END IF;
 IF (NEW.entry_type,NEW.result_mode,NEW.rules,NEW.winner_count,NEW.entry_xp,NEW.first_xp,NEW.second_xp,NEW.third_xp,NEW.likes_mission_xp) IS DISTINCT FROM (OLD.entry_type,OLD.result_mode,OLD.rules,OLD.winner_count,OLD.entry_xp,OLD.first_xp,OLD.second_xp,OLD.third_xp,OLD.likes_mission_xp) THEN RAISE EXCEPTION 'settings_locked';END IF;
 IF NEW.max_participants IS DISTINCT FROM OLD.max_participants AND (_c.status='closed' OR OLD.max_participants IS NULL OR (NEW.max_participants IS NOT NULL AND NEW.max_participants<OLD.max_participants)) THEN RAISE EXCEPTION 'settings_locked';END IF;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_settings_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_streak(_user uuid)
 RETURNS TABLE(current_streak integer, best_streak integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 WITH days AS(SELECT DISTINCT (e.created_at AT TIME ZONE 'UTC')::date d FROM public.social_entries e JOIN public.social_entry_owners o ON o.entry_id=e.id JOIN public.social_entries c ON c.id=e.parent_id AND c.kind='competition' WHERE o.user_id=_user AND e.author_id=o.user_id AND e.status='published'),
 runs AS(SELECT d,d-(row_number() OVER(ORDER BY d))::int g FROM days),
 islands AS(SELECT max(d) last_day,count(*)::int len FROM runs GROUP BY g)
 SELECT coalesce((SELECT len FROM islands WHERE last_day>=(now() AT TIME ZONE 'UTC')::date-1 ORDER BY last_day DESC LIMIT 1),0),coalesce((SELECT max(len) FROM islands),0)$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_streak"(_user uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_submission_delete_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
 IF OLD.parent_id IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.social_entries c
   WHERE c.id=OLD.parent_id AND c.kind='competition'
 ) THEN
   RAISE EXCEPTION 'competition_submission_delete_blocked';
 END IF;
 RETURN OLD;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_submission_delete_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_competition_submission_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _c public.social_entries;_s public.social_competition_settings;
BEGIN
 IF TG_OP='UPDATE' AND NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
  IF EXISTS(SELECT 1 FROM public.social_entries WHERE id IN(OLD.parent_id,NEW.parent_id) AND kind='competition') THEN RAISE EXCEPTION 'submission_unavailable';END IF;
  RETURN NEW;
 END IF;
 IF NEW.parent_id IS NULL THEN RETURN NEW;END IF;
 SELECT * INTO _c FROM public.social_entries WHERE id=NEW.parent_id AND kind='competition' FOR UPDATE;
 IF NOT FOUND THEN RETURN NEW;END IF;
 SELECT * INTO _s FROM public.social_competition_settings WHERE competition_id=_c.id;
 IF NEW.kind<>'post' OR NEW.image_path IS NOT NULL THEN RAISE EXCEPTION 'unsupported_entry_type';END IF;
 IF _s.entry_type='poetry' AND (SELECT count(*) FROM regexp_split_to_table(NEW.body,E'\\r?\\n') l WHERE btrim(l)<>'')<2 THEN RAISE EXCEPTION 'unsupported_entry_type';END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN RAISE EXCEPTION 'submission_owner_locked';END IF;
  RETURN NEW;
 END IF;
 PERFORM public.social_competition_maintenance_check();
 IF _c.winner_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.social_competition_results WHERE competition_id=_c.id) THEN RAISE EXCEPTION 'submission_unavailable';END IF;
 IF NEW.author_id IS NULL THEN RAISE EXCEPTION 'invalid_submission_owner';END IF;
 IF EXISTS(SELECT 1 FROM public.social_entries e LEFT JOIN public.social_entry_owners o ON o.entry_id=e.id WHERE e.parent_id=_c.id AND (e.author_id=NEW.author_id OR o.user_id=NEW.author_id)) THEN RAISE EXCEPTION 'submission_unavailable';END IF;
 IF _s.max_participants IS NOT NULL AND (SELECT count(*) FROM public.social_entries e WHERE e.parent_id=_c.id)>=_s.max_participants THEN RAISE EXCEPTION 'competition_full';END IF;
 RETURN NEW;
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_competition_submission_guard"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_entry_dto(e social_entries)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$SELECT jsonb_build_object('id',e.id,'kind',e.kind,'title',e.title,'body',e.body,'authorId',CASE WHEN e.kind='confession' THEN NULL ELSE e.author_id END,'authorName',CASE WHEN e.kind='confession' THEN 'Anonymous' ELSE e.author_name END,'createdAt',e.created_at,'status',e.status,'category',e.category,'language',e.language,'communityId',e.community_id,'likes',(SELECT count(*) FROM public.social_interactions WHERE entry_id=e.id AND kind='like'),'comments',(SELECT count(*) FROM public.social_interactions WHERE entry_id=e.id AND kind='comment'),'votes',(SELECT count(*) FROM public.social_interactions WHERE entry_id=e.id AND kind='vote'),'liked',EXISTS(SELECT 1 FROM public.social_interactions WHERE entry_id=e.id AND kind='like' AND user_id=auth.uid()),'bookmarked',EXISTS(SELECT 1 FROM public.social_interactions WHERE entry_id=e.id AND kind='bookmark' AND user_id=auth.uid()),'member',EXISTS(SELECT 1 FROM public.social_interactions WHERE entry_id=e.id AND kind='member' AND user_id=auth.uid()),'voted',EXISTS(SELECT 1 FROM public.social_interactions WHERE kind='vote' AND competition_id=e.parent_id AND user_id=auth.uid()),'startsAt',e.starts_at,'endsAt',e.ends_at,'reward',e.reward,'winnerId',e.winner_id,'parentId',e.parent_id,'imagePath',e.image_path,'backgroundId',e.background_id,'owned',public.social_owns_entry(e.id))$function$
;

REVOKE ALL ON FUNCTION "public"."social_entry_dto"(e social_entries) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_entry_dto"(e social_entries) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_entry_dto"(e social_entries) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_entry_self_visible(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN RETURN auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.social_entries e WHERE e.id=_id AND (e.status IN('published','closed') OR public.social_owns_entry(e.id) OR public.current_user_has_role('admin')) AND (e.community_id IS NULL OR EXISTS(SELECT 1 FROM public.social_entries c WHERE c.id=e.community_id AND c.status='published' AND (EXISTS(SELECT 1 FROM public.social_interactions m WHERE m.entry_id=c.id AND m.user_id=auth.uid() AND m.kind='member') OR public.social_owns_entry(c.id))) OR public.current_user_has_role('admin')));END$function$
;

REVOKE ALL ON FUNCTION "public"."social_entry_self_visible"(_id uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_is_community_member(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN RETURN auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.social_entries c WHERE c.id=_id AND c.kind='community' AND (public.social_owns_entry(c.id) OR EXISTS(SELECT 1 FROM public.social_interactions m WHERE m.entry_id=c.id AND m.user_id=auth.uid() AND m.kind='member') OR public.current_user_has_role('admin')));END$function$
;

REVOKE ALL ON FUNCTION "public"."social_is_community_member"(_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_is_community_member"(_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_is_community_member"(_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_owns_entry(_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN RETURN EXISTS(SELECT 1 FROM public.social_entry_owners WHERE entry_id=_id AND user_id=auth.uid());END$function$
;

REVOKE ALL ON FUNCTION "public"."social_owns_entry"(_id uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_owns_entry"(_id uuid) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_owns_entry"(_id uuid) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_page(_section text, _search text DEFAULT ''::text, _page integer DEFAULT 0, _filter text DEFAULT 'all'::text, _entry_id uuid DEFAULT NULL::uuid, _period text DEFAULT 'all'::text, _admin boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid:=auth.uid();_kind text;_entries jsonb:='[]';_profiles jsonb:='[]';_topics jsonb:='[]';_profile_more boolean:=false;_members jsonb:='[]';_comments jsonb:='[]';_notifications jsonb:='[]';_transactions jsonb:='[]';_preferences jsonb:='{}';_stats jsonb:='{}';_xp bigint;_roster jsonb;_since timestamptz;_more boolean:=false;
BEGIN
 IF _section IS NULL OR _search IS NULL OR _page IS NULL OR _filter IS NULL OR _period IS NULL OR _admin IS NULL OR _section NOT IN('home','feed','trending','poetry','confessions','competitions','communities','live-arena','radio','profile','find-friends','friend-requests','leaderboard','notifications','wallet','rewards','levels','users','profiles','features','settings') OR _period NOT IN('all','week','month') THEN RAISE EXCEPTION 'invalid_page';END IF;
 IF _section IN('radio','rewards','levels','users','profiles','features','settings') AND (NOT _admin OR (public.current_user_has_role('admin') IS NOT TRUE)) THEN RAISE EXCEPTION 'forbidden';END IF;
 IF _uid IS NULL OR _page<0 OR _page>10000 OR length(_search)>100 THEN RAISE EXCEPTION 'unauthorized';END IF;
 IF _admin AND (public.current_user_has_role('admin') IS NOT TRUE) THEN RAISE EXCEPTION 'forbidden';END IF;
 IF public.social_caller_banned() THEN RAISE EXCEPTION 'restricted';END IF;
 IF (public.current_user_has_role('admin') IS NOT TRUE) AND (public.social_flag(CASE _section WHEN 'trending' THEN 'feed' WHEN 'live-arena' THEN 'live' ELSE _section END) IS FALSE OR public.social_flag('maintenance') IS TRUE) THEN RAISE EXCEPTION 'feature_disabled';END IF;
 _since:=CASE WHEN _period='week' THEN now()-interval '7 days' WHEN _period='month' THEN now()-interval '30 days' ELSE '-infinity'::timestamptz END;
 _kind:=CASE _section WHEN 'feed' THEN 'post' WHEN 'trending' THEN 'post' WHEN 'poetry' THEN 'poem' WHEN 'confessions' THEN 'confession' WHEN 'competitions' THEN 'competition' WHEN 'communities' THEN 'community' WHEN 'live-arena' THEN 'live' WHEN 'radio' THEN 'live' ELSE NULL END;
 IF _entry_id IS NOT NULL AND (_kind IS NULL OR NOT EXISTS(SELECT 1 FROM public.social_entries e WHERE e.id=_entry_id AND e.kind=_kind AND e.parent_id IS NULL)) THEN RAISE EXCEPTION 'detail_unavailable';END IF;
 IF _kind IS NOT NULL OR _entry_id IS NOT NULL OR _section='home' THEN
 SELECT coalesce(jsonb_agg(public.social_entry_dto(t.r) ORDER BY t.rank DESC,t.created_at DESC,t.id),'[]'),count(*)>30 INTO _entries,_more FROM(SELECT e AS r,CASE WHEN _section='trending' THEN ((SELECT count(*) FROM public.social_interactions WHERE entry_id=e.id AND kind='like')+2*(SELECT count(*) FROM public.social_interactions WHERE entry_id=e.id AND kind='comment'))/power(greatest(extract(epoch FROM now()-e.created_at)/3600,0)+2,1.5) ELSE 0 END AS rank,e.created_at,e.id FROM public.social_entries e WHERE (_entry_id IS NOT NULL AND (e.id=_entry_id OR (_kind='competition' AND e.parent_id=_entry_id) OR (_kind='community' AND e.community_id=_entry_id)) OR _entry_id IS NULL AND (_kind IS NULL OR e.kind=_kind) AND e.parent_id IS NULL) AND (e.title ILIKE '%'||replace(replace(_search,'%',''),'_','')||'%' OR e.body ILIKE '%'||replace(replace(_search,'%',''),'_','')||'%' OR e.category ILIKE '%'||replace(replace(_search,'%',''),'_','')||'%') AND (_filter='all' OR _filter='mine' AND public.social_owns_entry(e.id) OR _admin AND e.status=_filter) AND e.created_at>=_since ORDER BY rank DESC,e.created_at DESC,e.id OFFSET _page*30 LIMIT 31)t;
 IF jsonb_array_length(_entries)>30 THEN _entries:=_entries-30;END IF;
 END IF;
 IF _entry_id IS NOT NULL THEN
 SELECT coalesce(jsonb_agg(public.social_entry_dto(t::public.social_entries) ORDER BY t.created_at,t.id),'[]'),count(*)>30 INTO _entries,_more FROM(SELECT e.* FROM public.social_entries e WHERE ((_kind='competition' AND e.parent_id=_entry_id) OR (_kind='community' AND e.community_id=_entry_id)) ORDER BY e.created_at,e.id OFFSET _page*30 LIMIT 31)t;
 IF jsonb_array_length(_entries)>30 THEN _entries:=_entries-30;END IF;
 SELECT jsonb_build_array(public.social_entry_dto(e))||_entries INTO _entries FROM public.social_entries e WHERE e.id=_entry_id;
 END IF;
 IF _entry_id IS NOT NULL AND _kind='community' AND public.social_is_community_member(_entry_id) THEN _roster:=public.social_community_members(_entry_id,_page);_members:=_roster->'members';_more:=_more OR (_roster->>'more')::boolean;END IF;
 IF _entry_id IS NOT NULL THEN SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'entryId',c.entry_id,'parentId',c.parent_id,'authorId',c.user_id,'authorName',c.author_name,'body',c.body,'createdAt',c.created_at) ORDER BY c.created_at,c.id),'[]') INTO _comments FROM(SELECT * FROM public.social_interactions WHERE entry_id=_entry_id AND kind='comment' ORDER BY created_at,id OFFSET _page*30 LIMIT 31)c;IF jsonb_array_length(_comments)>30 THEN _comments:=_comments-30;_more:=true;END IF;END IF;
 IF _section IN('profile','find-friends','friend-requests','leaderboard','home','users','profiles') OR (_section='trending' AND _filter='users') THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'username',p.username,'bio',p.bio,'avatarUrl',p.avatar_url,'gender',p.gender,'friendship',coalesce((SELECT CASE WHEN f.status='accepted' THEN 'friends' WHEN f.requester_id=_uid THEN 'outgoing' ELSE 'incoming' END FROM public.social_friendships f WHERE (f.requester_id=_uid AND f.recipient_id=p.id) OR(f.recipient_id=_uid AND f.requester_id=p.id)),'none'),'xp',public.social_visible_xp(p.id,_since),'trendingScore',CASE WHEN _section='trending' THEN coalesce((SELECT count(i.id) FROM public.social_entries e JOIN public.social_interactions i ON i.entry_id=e.id AND i.kind IN('like','comment') WHERE e.author_id=p.id AND e.status='published' AND e.created_at>=_since),0) ELSE 0 END) ORDER BY p._rank DESC,p.display_name,p.id),'[]'),count(*)>30 INTO _profiles,_profile_more FROM(SELECT p.*,CASE WHEN _section='leaderboard' THEN public.social_visible_xp(p.id,_since) WHEN _section='trending' THEN coalesce((SELECT count(i.id) FROM public.social_entries e JOIN public.social_interactions i ON i.entry_id=e.id AND i.kind IN('like','comment') WHERE e.author_id=p.id AND e.status='published' AND e.created_at>=_since),0) ELSE 0 END AS _rank FROM public.profiles p WHERE (_section NOT IN('profile','home') OR p.id=_uid) AND p.display_name ILIKE '%'||replace(replace(_search,'%',''),'_','')||'%' AND (_section<>'friend-requests' OR EXISTS(SELECT 1 FROM public.social_friendships f WHERE ((f.requester_id=_uid AND f.recipient_id=p.id) OR(f.recipient_id=_uid AND f.requester_id=p.id)) AND (_filter='all' OR _filter='friends' AND f.status='accepted' OR _filter='incoming' AND f.recipient_id=_uid AND f.status='pending' OR _filter='outgoing' AND f.requester_id=_uid AND f.status='pending'))) ORDER BY _rank DESC,p.display_name,p.id OFFSET _page*30 LIMIT 31)p;
 IF jsonb_array_length(_profiles)>30 THEN _profiles:=_profiles-30;END IF;_more:=_more OR _profile_more;
 END IF;
 IF _section='trending' AND _filter='topics' THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('name',t.category,'posts',t.posts,'score',t.score) ORDER BY t.score DESC,t.category),'[]'),count(*)>30 INTO _topics,_more FROM(SELECT e.category,count(*) AS posts,sum((SELECT count(*) FROM public.social_interactions i WHERE i.entry_id=e.id AND i.kind IN('like','comment'))) AS score FROM public.social_entries e WHERE e.kind='post' AND e.status='published' AND e.category<>'' AND e.created_at>=_since AND e.category ILIKE '%'||replace(replace(_search,'%',''),'_','')||'%' GROUP BY e.category ORDER BY score DESC,e.category OFFSET _page*30 LIMIT 31)t;
 IF jsonb_array_length(_topics)>30 THEN _topics:=_topics-30;END IF;
 END IF;
 IF _section='notifications' THEN SELECT coalesce(jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'body',n.body,'link',n.link,'readAt',n.read_at,'createdAt',n.created_at) ORDER BY n.created_at DESC,n.id),'[]'),count(*)>30 INTO _notifications,_more FROM(SELECT * FROM public.social_notifications WHERE user_id=_uid ORDER BY created_at DESC,id OFFSET _page*30 LIMIT 31)n;IF jsonb_array_length(_notifications)>30 THEN _notifications:=_notifications-30;END IF;END IF;
 SELECT coalesce(sum(amount),0) INTO _xp FROM public.social_ledger WHERE user_id=_uid AND currency='xp';
 IF _section IN('wallet','rewards','levels') THEN SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'userId',t.user_id,'amount',t.amount,'currency',t.currency,'reason',t.reason,'createdAt',t.created_at) ORDER BY t.created_at DESC,t.id),'[]'),count(*)>30 INTO _transactions,_more FROM(SELECT * FROM public.social_ledger WHERE _admin OR user_id=_uid ORDER BY created_at DESC,id OFFSET _page*30 LIMIT 31)t;IF jsonb_array_length(_transactions)>30 THEN _transactions:=_transactions-30;END IF;END IF;
 SELECT coalesce(settings,'{}') INTO _preferences FROM public.social_preferences WHERE user_id=_uid;
 IF _section IN('features','settings') AND _admin THEN SELECT coalesce(jsonb_object_agg(key,value),'{}') INTO _preferences FROM public.social_configuration;END IF;
 IF _section='home' THEN _stats:=jsonb_build_object('friends',(SELECT count(*) FROM public.social_friendships WHERE status='accepted' AND (requester_id=_uid OR recipient_id=_uid)),'notifications',(SELECT count(*) FROM public.social_notifications WHERE user_id=_uid AND read_at IS NULL),'contributions',(SELECT count(*) FROM public.social_entry_owners WHERE user_id=_uid),'xp',_xp);END IF;
 RETURN jsonb_build_object('ready',true,'message',NULL,'entries',_entries,'profiles',_profiles,'comments',_comments,'notifications',_notifications,'transactions',_transactions,'stats',_stats,'hasMore',_more,'xp',_xp,'preferences',coalesce(_preferences,'{}'),'admin',_admin,'members',_members,'topics',_topics);
END$function$
;

REVOKE ALL ON FUNCTION "public"."social_page"(_section text, _search text, _page integer, _filter text, _entry_id uuid, _period text, _admin boolean) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_page"(_section text, _search text, _page integer, _filter text, _entry_id uuid, _period text, _admin boolean) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_page"(_section text, _search text, _page integer, _filter text, _entry_id uuid, _period text, _admin boolean) TO "service_role";

CREATE OR REPLACE FUNCTION public.social_touch_updated()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN NEW.updated_at:=now();RETURN NEW;END$function$
;

REVOKE ALL ON FUNCTION "public"."social_touch_updated"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_validate_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
 IF NEW.kind NOT IN('post','poem','confession','competition','community','live','announcement') OR NEW.status NOT IN('draft','pending','published','closed') OR length(NEW.title)>160 OR length(btrim(NEW.body)) NOT BETWEEN 1 AND 5000 OR length(NEW.category)>40 OR length(NEW.language)>40 THEN RAISE EXCEPTION 'invalid_content';END IF;
 IF NEW.parent_id IS NOT NULL AND NEW.parent_id=NEW.id THEN RAISE EXCEPTION 'invalid_parent';END IF;
 IF NEW.reward<>0 THEN RAISE EXCEPTION 'coins_out_of_scope';END IF;
 IF NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.social_entries p WHERE p.id=NEW.parent_id AND p.kind='competition' AND NEW.kind='post' AND NEW.community_id IS NOT DISTINCT FROM p.community_id) THEN RAISE EXCEPTION 'invalid_parent';END IF;
 IF NEW.community_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.social_entries c WHERE c.id=NEW.community_id AND c.kind='community' AND c.id<>NEW.id) THEN RAISE EXCEPTION 'invalid_community';END IF;
 IF NEW.kind='confession' AND (NEW.author_id IS NOT NULL OR NEW.author_name<>'Anonymous') THEN RAISE EXCEPTION 'anonymous_identity_must_be_private';END IF;
 IF NEW.reward NOT BETWEEN 0 AND 1000000 OR (NEW.kind='competition' AND (NEW.starts_at IS NULL OR NEW.ends_at IS NULL OR NEW.ends_at<=NEW.starts_at)) THEN RAISE EXCEPTION 'invalid_competition';END IF;
 NEW.updated_at:=now();RETURN NEW;END$function$
;

REVOKE ALL ON FUNCTION "public"."social_validate_entry"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_validate_interaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
 IF NEW.kind='vote' AND NOT EXISTS(SELECT 1 FROM public.social_entries e WHERE e.id=NEW.entry_id AND e.parent_id=NEW.competition_id AND e.kind='post') THEN RAISE EXCEPTION 'invalid_vote_target';END IF;
 IF NEW.kind='comment' AND NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.social_interactions p WHERE p.id=NEW.parent_id AND p.entry_id=NEW.entry_id AND p.kind='comment') THEN RAISE EXCEPTION 'invalid_reply';END IF;
 RETURN NEW;END$function$
;

REVOKE ALL ON FUNCTION "public"."social_validate_interaction"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_validate_ledger()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN IF NEW.currency<>'xp' OR NEW.amount=0 OR abs(NEW.amount)>1000000 OR length(btrim(NEW.reason)) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'invalid_adjustment';END IF;RETURN NEW;END$function$
;

REVOKE ALL ON FUNCTION "public"."social_validate_ledger"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.social_visible_xp(_profile_id uuid, _since timestamp with time zone DEFAULT '-infinity'::timestamp with time zone)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=_profile_id AND (p.id=auth.uid() OR public.chat_is_staff() OR EXISTS(SELECT 1 FROM public.chat_room_members m WHERE m.user_id=p.id AND public.chat_can_read_room(m.room_id)) OR EXISTS(SELECT 1 FROM public.chat_conversation_members m WHERE m.user_id=p.id AND public.chat_is_conversation_member(m.conversation_id)))) THEN RAISE EXCEPTION 'profile_unavailable';END IF;
 RETURN greatest(coalesce((SELECT sum(amount) FROM public.social_ledger WHERE user_id=_profile_id AND currency='xp' AND created_at>=_since),0),0);END$function$
;

REVOKE ALL ON FUNCTION "public"."social_visible_xp"(_profile_id uuid, _since timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."social_visible_xp"(_profile_id uuid, _since timestamp with time zone) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."social_visible_xp"(_profile_id uuid, _since timestamp with time zone) TO "service_role";

CREATE OR REPLACE FUNCTION public.system_commit_configuration(_actor uuid, _action text, _identifier text, _public jsonb, _secret jsonb DEFAULT NULL::jsonb, _expected integer DEFAULT 0, _status text DEFAULT 'pending'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _version integer; _current jsonb;
BEGIN
IF NOT EXISTS(SELECT 1 FROM public.system_config_admins a JOIN public.user_roles r ON r.user_id=a.user_id AND r.role='admin' WHERE a.user_id=_actor) THEN RAISE EXCEPTION 'Configuration administrator required'; END IF;
IF _action NOT IN ('save_integration','save_runtime','save_secret','install_step','install_lock','install_unlock','test') THEN RAISE EXCEPTION 'Invalid action'; END IF;
PERFORM pg_advisory_xact_lock(hashtext('yaarzo_config:'||_identifier));
IF _action='save_integration' THEN
IF _identifier='supabase' AND (_public->>'projectId') IS DISTINCT FROM 'eryvhdthinvdhsbmvwyj' THEN RAISE EXCEPTION 'Protected live project cannot be replaced'; END IF;
SELECT version INTO _version FROM public.system_integrations WHERE identifier=_identifier FOR UPDATE;
IF coalesce(_version,0)<>_expected THEN RAISE EXCEPTION 'Configuration changed; reload and retry'; END IF;
INSERT INTO public.system_integrations(identifier,integration_type,display_name,enabled,public_configuration,connection_status,last_tested_at,version) VALUES(_identifier,_identifier,_identifier,coalesce((_public->>'enabled')::boolean,false),_public,_status,CASE WHEN _status='connected' THEN now() ELSE NULL END,_expected+1) ON CONFLICT(identifier) DO UPDATE SET enabled=EXCLUDED.enabled,public_configuration=EXCLUDED.public_configuration,connection_status=EXCLUDED.connection_status,last_tested_at=EXCLUDED.last_tested_at,version=EXCLUDED.version;
ELSIF _action IN ('save_runtime','install_step','install_lock','install_unlock') THEN
IF _identifier NOT IN ('application','installer') THEN RAISE EXCEPTION 'Invalid setting'; END IF;
SELECT value,version INTO _current,_version FROM public.system_runtime_settings WHERE key=_identifier FOR UPDATE;
IF coalesce(_version,0)<>_expected THEN RAISE EXCEPTION 'Configuration changed; reload and retry'; END IF;
IF _identifier='installer' AND coalesce((_current->>'locked')::boolean,false) AND _action<>'install_unlock' THEN RAISE EXCEPTION 'Installer locked'; END IF;
INSERT INTO public.system_runtime_settings(key,value,version) VALUES(_identifier,_public,_expected+1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,version=EXCLUDED.version;
END IF;
IF _secret IS NOT NULL THEN
INSERT INTO public.system_secret_store(name,ciphertext,iv,key_version,updated_by) VALUES(_secret->>'name',_secret->>'ciphertext',_secret->>'iv','v1',_actor) ON CONFLICT(name) DO UPDATE SET ciphertext=EXCLUDED.ciphertext,iv=EXCLUDED.iv,key_version='v1',updated_by=_actor;
END IF;
INSERT INTO public.system_configuration_audit(administrator_id,action,integration_identifier,changed_names,success) VALUES(_actor,_action,_identifier,ARRAY(SELECT jsonb_object_keys(coalesce(_public,'{}'))) || CASE WHEN _secret IS NULL THEN '{}'::text[] ELSE ARRAY[_secret->>'name'] END,CASE WHEN _action='test' THEN _status='connected' ELSE true END);
RETURN jsonb_build_object('ok',true,'version',_expected+1);
END $function$
;

REVOKE ALL ON FUNCTION "public"."system_commit_configuration"(_actor uuid, _action text, _identifier text, _public jsonb, _secret jsonb, _expected integer, _status text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."system_commit_configuration"(_actor uuid, _action text, _identifier text, _public jsonb, _secret jsonb, _expected integer, _status text) TO "service_role";

CREATE OR REPLACE FUNCTION public.system_config_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN NEW.updated_at=now(); RETURN NEW; END $function$
;

REVOKE ALL ON FUNCTION "public"."system_config_touch"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."system_config_touch"() TO PUBLIC;

CREATE OR REPLACE FUNCTION public.system_is_config_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.system_config_admins WHERE user_id=(SELECT auth.uid())) AND public.current_user_has_role('admin'); $function$
;

REVOKE ALL ON FUNCTION "public"."system_is_config_admin"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."system_is_config_admin"() TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."system_is_config_admin"() TO "service_role";

CREATE OR REPLACE FUNCTION public.system_public_runtime()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT jsonb_build_object('websocket',coalesce((SELECT jsonb_build_object('url',public_configuration->>'url','enabled',enabled AND connection_status='connected','chatEnabled',public_configuration->'chatEnabled','timeoutMs',public_configuration->'timeoutMs','reconnect',public_configuration->'reconnect') FROM public.system_integrations WHERE identifier='websocket'),'null'::jsonb),'multiplayer',coalesce((SELECT jsonb_build_object('url',public_configuration->>'url','enabled',enabled AND connection_status='connected') FROM public.system_integrations WHERE identifier='multiplayer'),'null'::jsonb),'application',coalesce((SELECT jsonb_build_object('name',value->>'name','domain',value->>'domain') FROM public.system_runtime_settings WHERE key='application'),'null'::jsonb)); $function$
;

REVOKE ALL ON FUNCTION "public"."system_public_runtime"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."system_public_runtime"() TO "service_role";

CREATE OR REPLACE FUNCTION public.system_schema_readiness()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT jsonb_build_object('tables',coalesce((SELECT jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity,'indexes',(SELECT count(*) FROM pg_index i WHERE i.indrelid=c.oid),'policies',(SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'),'[]'::jsonb),'functions',coalesce((SELECT jsonb_agg(p.proname) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'),'[]'::jsonb),'triggers',coalesce((SELECT jsonb_agg(t.tgname) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal),'[]'::jsonb)); $function$
;

REVOKE ALL ON FUNCTION "public"."system_schema_readiness"() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."system_schema_readiness"() TO "service_role";

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $function$
;

REVOKE ALL ON FUNCTION "public"."touch_updated_at"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.yaarzo_game_commit(_room uuid, _version integer, _actor uuid, _request uuid, _transport uuid, _snapshot jsonb, _results jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE oldrow public.yaarzo_game_rooms; prior jsonb; nextrow jsonb; r jsonb; match uuid;
BEGIN
 PERFORM 1 FROM public.yaarzo_game_transports WHERE user_id=_actor AND transport_id=_transport FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'transport_replaced';END IF;
 SELECT * INTO oldrow FROM public.yaarzo_game_rooms WHERE id=_room FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'room_unavailable';END IF;
 SELECT snapshot INTO prior FROM public.yaarzo_game_commands WHERE room_id=_room AND actor_id=_actor AND request_id=_request;
 IF FOUND THEN RETURN prior;END IF;
 IF oldrow.version<>_version THEN RAISE EXCEPTION 'version_conflict';END IF;
 IF oldrow.snapshot->>'status'='ENDED' THEN RAISE EXCEPTION 'match_immutable';END IF;
 IF _snapshot->>'id' IS DISTINCT FROM _room::text OR _snapshot->>'hostId' IS DISTINCT FROM oldrow.snapshot->>'hostId' OR _snapshot->>'gameType' IS DISTINCT FROM oldrow.snapshot->>'gameType' OR _snapshot->>'private' IS DISTINCT FROM oldrow.snapshot->>'private' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(_snapshot->'players') p WHERE p->>'id'=_actor::text AND p->>'isBot'='false') THEN RAISE EXCEPTION 'invalid_snapshot';END IF;
 IF oldrow.snapshot->>'matchId' IS NOT NULL AND _snapshot->>'matchId' IS DISTINCT FROM oldrow.snapshot->>'matchId' THEN RAISE EXCEPTION 'match_identity_changed';END IF;
 nextrow=jsonb_set(_snapshot,'{version}',to_jsonb(_version+1));
 IF nextrow->>'status'='ENDED' THEN
  match=(nextrow->>'matchId')::uuid;
  IF match IS NULL OR nextrow#>>'{state,status}' IS DISTINCT FROM 'GAME_OVER' OR jsonb_array_length(_results)<>(SELECT count(*) FROM jsonb_array_elements(nextrow->'players') p WHERE p->>'isBot'='false') THEN RAISE EXCEPTION 'invalid_results';END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_results) LOOP
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(nextrow->'players') p WHERE p->>'id'=r->>'user_id' AND p->>'isBot'='false') OR r->>'outcome' IS DISTINCT FROM (CASE WHEN nextrow#>>'{state,winnerId}' IS NULL THEN 'draw' WHEN nextrow#>>'{state,winnerId}'=r->>'user_id' THEN 'win' ELSE 'loss' END) THEN RAISE EXCEPTION 'invalid_result_player';END IF;
   INSERT INTO public.yaarzo_game_results(match_id,room_id,user_id,game_type,placement,score,outcome) VALUES(match,_room,(r->>'user_id')::uuid,nextrow->>'gameType',(r->>'placement')::integer,(r->>'score')::integer,r->>'outcome');
  END LOOP;
 ELSIF jsonb_array_length(_results)<>0 THEN RAISE EXCEPTION 'premature_results';END IF;
 UPDATE public.yaarzo_game_rooms SET version=_version+1,snapshot=nextrow WHERE id=_room;
 INSERT INTO public.yaarzo_game_commands(room_id,actor_id,request_id,snapshot) VALUES(_room,_actor,_request,nextrow);
 RETURN nextrow;
END $function$
;

REVOKE ALL ON FUNCTION "public"."yaarzo_game_commit"(_room uuid, _version integer, _actor uuid, _request uuid, _transport uuid, _snapshot jsonb, _results jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."yaarzo_game_commit"(_room uuid, _version integer, _actor uuid, _request uuid, _transport uuid, _snapshot jsonb, _results jsonb) TO "service_role";

CREATE OR REPLACE FUNCTION public.yaarzo_game_leaderboard(_game text DEFAULT NULL::text, _friends boolean DEFAULT false, _page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'private'
AS $function$
 SELECT private.yaarzo_game_leaderboard(_game,_friends,_page);
$function$
;

REVOKE ALL ON FUNCTION "public"."yaarzo_game_leaderboard"(_game text, _friends boolean, _page integer) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."yaarzo_game_leaderboard"(_game text, _friends boolean, _page integer) TO "authenticated";

CREATE OR REPLACE FUNCTION public.yaarzo_game_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN NEW.updated_at=now();RETURN NEW;END $function$
;

REVOKE ALL ON FUNCTION "public"."yaarzo_game_touch"() FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.yaarzo_manage_room(_action text, _payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _uid uuid:=auth.uid();_room uuid;_target uuid;_request uuid;_row public.chat_rooms;_stored public.social_requests;_result jsonb;_admin boolean;_hits int;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized';END IF;
 IF chat_private.is_restricted('ban',_uid,NULL,NULL) THEN RAISE EXCEPTION 'restricted';END IF;
 IF _action IS NULL OR _action NOT IN('edit','transfer','remove-member') OR jsonb_typeof(_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid_payload';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN('action','roomId','targetUserId','requestId','name','description','topic')) THEN RAISE EXCEPTION 'invalid_payload';END IF;
 _room:=(_payload->>'roomId')::uuid;_request:=(_payload->>'requestId')::uuid;_target:=nullif(_payload->>'targetUserId','')::uuid;
 IF _room IS NULL OR _request IS NULL THEN RAISE EXCEPTION 'invalid_payload';END IF;
 _admin:=public.current_user_has_role('admin') IS TRUE;
 IF NOT _admin THEN RAISE EXCEPTION 'forbidden';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('social_actor:'||_uid,0));
 SELECT * INTO _stored FROM public.social_requests WHERE actor_id=_uid AND request_id=_request;
 IF FOUND THEN IF _stored.payload_hash<>md5('room:'||_action||_payload::text) THEN RAISE EXCEPTION 'idempotency_key_reused';END IF;RETURN _stored.result;END IF;
 INSERT INTO public.social_rate_windows AS r VALUES(_uid,date_trunc('minute',now()),1) ON CONFLICT(actor_id,window_start) DO UPDATE SET hits=r.hits+1 RETURNING hits INTO _hits;
 IF _hits>60 THEN RAISE EXCEPTION 'rate_limited';END IF;
 SELECT * INTO _row FROM public.chat_rooms WHERE id=_room FOR UPDATE;
 IF NOT FOUND OR _row.archived_at IS NOT NULL THEN RAISE EXCEPTION 'forbidden';END IF;
 IF _action='edit' THEN
  IF length(btrim(coalesce(_payload->>'name',''))) NOT BETWEEN 2 AND 60 OR length(coalesce(_payload->>'description',''))>280 OR length(coalesce(_payload->>'topic',''))>140 THEN RAISE EXCEPTION 'invalid_metadata';END IF;
  UPDATE public.chat_rooms SET name=btrim(_payload->>'name'),description=coalesce(_payload->>'description',''),topic=coalesce(_payload->>'topic',''),updated_at=now() WHERE id=_room;
 ELSE
  IF _target IS NULL OR _target=_uid OR _target=_row.owner_id OR NOT EXISTS(SELECT 1 FROM public.chat_room_members WHERE room_id=_room AND user_id=_target) THEN RAISE EXCEPTION 'invalid_target';END IF;
  IF _action='transfer' THEN
   IF _row.is_lobby THEN RAISE EXCEPTION 'protected_lobby';END IF;
   IF chat_private.is_restricted('ban',_target,NULL,NULL) IS NOT FALSE OR chat_private.is_restricted('ban',_target,NULL,_room) IS NOT FALSE THEN RAISE EXCEPTION 'target_restricted';END IF;
   UPDATE public.chat_room_members SET role='member' WHERE room_id=_room AND user_id=_row.owner_id;
   UPDATE public.chat_room_members SET role='owner' WHERE room_id=_room AND user_id=_target;
   UPDATE public.chat_rooms SET owner_id=_target,updated_at=now() WHERE id=_room;
  ELSE
   DELETE FROM public.chat_room_members WHERE room_id=_room AND user_id=_target;
  END IF;
 END IF;
 _result:=jsonb_build_object('saved',true);
 INSERT INTO public.social_requests VALUES(_uid,_request,md5('room:'||_action||_payload::text),_result,now());
 INSERT INTO public.yaarzo_room_audit(room_id,actor_id,action,target_user_id,request_id) VALUES(_room,_uid,_action,_target,_request);
 RETURN _result;
END$function$
;

REVOKE ALL ON FUNCTION "public"."yaarzo_manage_room"(_action text, _payload jsonb) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION "public"."yaarzo_manage_room"(_action text, _payload jsonb) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."yaarzo_manage_room"(_action text, _payload jsonb) TO "service_role";
