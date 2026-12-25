CREATE SCHEMA yaarzo_identity_private;
REVOKE ALL ON SCHEMA yaarzo_identity_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA yaarzo_identity_private TO authenticated,service_role;
ALTER FUNCTION public.yaarzo_save_notification_preferences(boolean,boolean) SET SCHEMA yaarzo_identity_private;
CREATE FUNCTION public.yaarzo_save_notification_preferences(_sound boolean,_desktop boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$ BEGIN IF auth.uid() IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF; RETURN yaarzo_identity_private.yaarzo_save_notification_preferences(_sound,_desktop); END $$;
REVOKE ALL ON FUNCTION public.yaarzo_save_notification_preferences(boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_save_notification_preferences(boolean,boolean) TO authenticated,service_role;