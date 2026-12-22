-- yaarzo-seo-studio-orchestration
ALTER FUNCTION public.seo_studio_command(text,jsonb) RENAME TO seo_studio_private_dispatch;
REVOKE ALL ON FUNCTION public.seo_studio_private_dispatch(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.seo_studio_command(_action text,_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE c public.seo_studio_campaigns; result jsonb; ids uuid[]:='{}'; deps uuid[]; i integer; objective text; deliverable text; t jsonb;
BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 IF _action<>'pipeline' THEN RETURN public.seo_studio_private_dispatch(_action,_data); END IF;
 SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'studio_campaign_missing'; END IF;
 IF EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE campaign_id=c.id AND objective LIKE '[Department pipeline]%' AND status NOT IN ('Rejected','Deferred')) THEN RAISE EXCEPTION 'studio_duplicate_assignment'; END IF;
 FOREACH i IN ARRAY ARRAY[2,3,4,5,7,6,1] LOOP
  CASE i
   WHEN 2 THEN objective:='Country-wise keyword and intent research';deliverable:='Dated keyword clusters, intent, metrics or unavailable labels, ownership risks';deps:='{}';
   WHEN 3 THEN objective:='Competitor intelligence and content gaps';deliverable:='Source-dated competitor pages, verified or unavailable metrics, useful gaps';deps:='{}';
   WHEN 4 THEN objective:='Architecture and central keyword URL ownership';deliverable:='Existing inventory, overlap review, primary URLs, linking and migration risks';deps:=ARRAY[ids[1],ids[2]];
   WHEN 5 THEN objective:='Content strategy and approved brief recommendations';deliverable:='Market-specific briefs, intent, verified product claims, editorial priorities';deps:=ARRAY[ids[3]];
   WHEN 7 THEN objective:='Complete content drafts from reviewed briefs';deliverable:='Full landing/blog copy, metadata, headings, FAQs, links, CTAs, localization';deps:=ARRAY[ids[4]];
   WHEN 6 THEN objective:='Independent content and technical audit';deliverable:='Evidence-dated validation, severity, protected features, acceptance tests, rollback';deps:=ARRAY[ids[5],ids[3]];
   WHEN 1 THEN objective:='Director consolidation and final Site Kit';deliverable:='Resolve reviewed recommendations, exact-version decisions, Site Kit, blockers and owner actions';deps:=ids;
  END CASE;
  t:=public.seo_studio_private_command('task',jsonb_build_object('campaign_id',c.id,'objective','[Department pipeline] '||objective||': '||c.objective,'agent',i,'priority',c.priority,'evidence','Campaign evidence and shared records must be reviewed; missing sources/metrics are unavailable. No execution authorized by assignment.','expected_deliverable',deliverable,'acceptance_criteria','Complete usable deliverable; sources and collection dates; no invented metrics/claims; central ownership and locale checked; independent specialist review where complex; Director approval and documented acceptance verification before completion.','dependencies',to_jsonb(deps)));
  ids:=array_append(ids,(t->>'id')::uuid);
 END LOOP;
 RETURN jsonb_build_object('taskIds',to_jsonb(ids));
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.seo_studio_command(text,jsonb) TO authenticated;