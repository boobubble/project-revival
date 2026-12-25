-- yaarzo-platform-security-report
CREATE FUNCTION yaarzo_admin_private.yaarzo_admin_security() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
 'public_tables',(SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'),
 'tables_without_row_security',(SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity),
 'administrators',(SELECT count(*) FROM public.user_roles WHERE role='admin'),
 'moderators',(SELECT count(*) FROM public.user_roles WHERE role='moderator'),
 'public_policies',(SELECT count(*) FROM pg_catalog.pg_policies WHERE schemaname='public'),
 'catalog_browser_write_access',CASE WHEN has_table_privilege('authenticated','public.yaarzo_admin_catalog_records','INSERT') OR has_table_privilege('authenticated','public.yaarzo_admin_catalog_records','UPDATE') OR has_table_privilege('authenticated','public.yaarzo_admin_catalog_records','DELETE') THEN 1 ELSE 0 END,
 'username_email_browser_access',CASE WHEN has_function_privilege('anon','public.yaarzo_private_username_email(text)','EXECUTE') OR has_function_privilege('authenticated','public.yaarzo_private_username_email(text)','EXECUTE') THEN 1 ELSE 0 END
 );
END $$;
REVOKE ALL ON FUNCTION yaarzo_admin_private.yaarzo_admin_security() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION yaarzo_admin_private.yaarzo_admin_security() TO authenticated;
CREATE FUNCTION public.yaarzo_admin_security() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$ BEGIN IF auth.uid() IS NULL OR NOT public.current_user_has_role('admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF; RETURN yaarzo_admin_private.yaarzo_admin_security(); END $$;
REVOKE ALL ON FUNCTION public.yaarzo_admin_security() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_admin_security() TO authenticated;