-- yaarzo-seo-studio-chatgpt-handoff
ALTER FUNCTION public.seo_studio_command(text,jsonb) RENAME TO seo_studio_private_v2_command;
REVOKE ALL ON FUNCTION public.seo_studio_private_v2_command(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.seo_studio_command(_action text,_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE t public.seo_studio_tasks;
BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 IF _action='handoff' THEN
  SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
  IF NOT FOUND OR t.version IS DISTINCT FROM (_data->>'version')::integer THEN RAISE EXCEPTION 'studio_stale_version'; END IF;
  IF t.agent<>7 OR t.status NOT IN ('Approved','Completed') OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved' AND reviewer_agent=1) THEN RAISE EXCEPTION 'studio_approved_writer_required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND reviewer_agent=6 AND decision='Reviewed') THEN RAISE EXCEPTION 'studio_writer_audit_required'; END IF;
  IF t.status<>'Completed' OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND reviewer_agent=1 AND decision='Verified' AND length(btrim(verification))>0) THEN RAISE EXCEPTION 'studio_writer_verification_required'; END IF;
 END IF;
 RETURN public.seo_studio_private_v2_command(_action,_data);
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_command(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.seo_studio_command(text,jsonb) TO authenticated;
