-- Disable and preserve AI history/accounts/messages. Explicit authorization required.
BEGIN;
DO $$BEGIN IF current_user<>'postgres' OR current_setting('ai_room.rollback_confirmed',true) IS DISTINCT FROM 'disable-and-preserve' THEN RAISE EXCEPTION 'ai_room_rollback_confirmation_required';END IF;END$$;
UPDATE ai_room_private.settings SET data=data||'{"enabled":false}'::jsonb,updated_at=now();
UPDATE ai_room_private.rooms SET enabled=false,updated_at=now();
UPDATE ai_room_private.events SET status='cancelled' WHERE status='pending';
DELETE FROM public.chat_user_presence WHERE user_id IN(SELECT member_id FROM ai_room_private.profiles);
UPDATE ai_room_private.profiles SET room_id=NULL,online_until=NULL;
DROP TRIGGER IF EXISTS ai_room_enqueue ON public.chat_messages;
DROP TRIGGER IF EXISTS ai_room_welcome ON public.chat_user_presence;
REVOKE ALL ON FUNCTION public.ai_room_maintain(),public.ai_room_claim(),public.ai_room_finish(uuid,jsonb,text,boolean),public.ai_room_bind(uuid,uuid),public.ai_room_provisioning(),public.ai_room_verify_model(text,text) FROM service_role;
COMMIT;
