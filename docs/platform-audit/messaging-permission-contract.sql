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

