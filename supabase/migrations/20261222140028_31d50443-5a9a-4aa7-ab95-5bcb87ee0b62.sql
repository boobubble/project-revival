-- yaarzo-seo-studio-governance
ALTER TABLE public.seo_studio_tasks ADD COLUMN cms_content_id uuid REFERENCES public.seo_contents(id);
CREATE INDEX studio_task_cms_content ON public.seo_studio_tasks(cms_content_id);
ALTER FUNCTION public.seo_studio_command(text,jsonb) RENAME TO seo_studio_private_command;
REVOKE ALL ON FUNCTION public.seo_studio_private_command(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.seo_studio_command(_action text,_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE t public.seo_studio_tasks; c public.seo_studio_campaigns; result jsonb; blocks jsonb; snap jsonb;
BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 IF _action='campaign_status' THEN
  SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio_campaign_missing'; END IF;
  IF _data->>'status'='Completed' AND (NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE campaign_id=c.id) OR EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE campaign_id=c.id AND status<>'Completed')) THEN RAISE EXCEPTION 'studio_campaign_tasks_incomplete'; END IF;
  IF length(btrim(coalesce(_data->>'reason','')))=0 THEN RAISE EXCEPTION 'studio_reason_required'; END IF;
  UPDATE public.seo_studio_campaigns SET status=_data->>'status' WHERE id=c.id;
  INSERT INTO public.seo_studio_records(campaign_id,kind,registry_key,country,language,version,body,reason) VALUES(c.id,'knowledge','campaign-status:'||c.id,c.country,c.language,coalesce((SELECT max(version)+1 FROM public.seo_studio_records WHERE kind='knowledge' AND registry_key='campaign-status:'||c.id AND country=c.country AND language=c.language),1),jsonb_build_object('from',c.status,'to',_data->>'status'),_data->>'reason');
  RETURN jsonb_build_object('saved',true);
 ELSIF _action='handoff' THEN
  SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
  IF NOT FOUND OR t.version IS DISTINCT FROM (_data->>'version')::integer THEN RAISE EXCEPTION 'studio_stale_version'; END IF;
  IF t.agent<>7 OR t.status NOT IN ('Approved','Completed') OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved') THEN RAISE EXCEPTION 'studio_approved_writer_required'; END IF;
  IF t.cms_content_id IS NOT NULL THEN RETURN jsonb_build_object('contentId',t.cms_content_id); END IF;
  IF length(btrim(coalesce(_data->>'title','')))=0 OR length(_data->>'title')>200 THEN RAISE EXCEPTION 'studio_title_required'; END IF;
  SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=t.campaign_id;
  SELECT jsonb_agg(jsonb_build_object('id','writer-'||n,'type','paragraph','text',substr(t.deliverable,n,6000)) ORDER BY n) INTO blocks FROM generate_series(1,length(t.deliverable),6000) n;
  snap:=jsonb_build_object('version',1,'title',_data->>'title','h1',_data->>'title','summary','','authorName','Yaarzo Team','seo',jsonb_build_object('metaTitle',_data->>'title','metaDescription','','canonicalUrl','','noindex',false,'ogTitle','','ogDescription',''),'primaryCta',jsonb_build_object('label','','href',''),'blocks',blocks,'media','[]'::jsonb,'relations','[]'::jsonb);
  result:=public.seo_create_content(_data->>'content_type',_data->>'slug',_data->>'language_code',c.country,NULL,snap,'SEO Studio writer handoff; exact task v'||t.version);
  UPDATE public.seo_studio_tasks SET cms_content_id=(result->>'contentId')::uuid WHERE id=t.id;
  RETURN result;
 ELSE
  IF _action='decision' AND _data->>'decision'='Approved' THEN
   SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
   IF t.priority IN ('P0','P1') AND NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Reviewed' AND reviewer_agent<>t.agent) THEN RAISE EXCEPTION 'studio_independent_review_required'; END IF;
  END IF;
  RETURN public.seo_studio_private_command(_action,_data);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.seo_studio_command(text,jsonb) TO authenticated;