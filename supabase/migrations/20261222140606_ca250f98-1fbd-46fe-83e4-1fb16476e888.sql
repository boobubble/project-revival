-- yaarzo-seo-studio-registry-access
CREATE OR REPLACE FUNCTION public.seo_studio_registry(_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF public.current_user_has_role('admin') IS DISTINCT FROM true THEN RAISE EXCEPTION 'seo_admin_required'; END IF;
 IF _page IS NULL OR _page<0 OR _page>10000 THEN RAISE EXCEPTION 'studio_page_invalid'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO result FROM (SELECT * FROM (SELECT DISTINCT ON (kind,registry_key,country,language) * FROM public.seo_studio_records ORDER BY kind,registry_key,country,language,version DESC) latest ORDER BY created_at DESC,id LIMIT 51 OFFSET _page*50) x;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_registry(integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.seo_studio_registry(integer) TO authenticated;