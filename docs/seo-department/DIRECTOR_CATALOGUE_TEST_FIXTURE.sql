-- Read-only catalogue snapshot of existing Director governance, 2026-12-23.
-- Test fixture only: reproduces live rules that were missing from recorded migration files.
ALTER TABLE public.seo_studio_tasks DROP CONSTRAINT IF EXISTS seo_studio_tasks_status_check;
ALTER TABLE public.seo_studio_tasks ADD CONSTRAINT seo_studio_tasks_status_check CHECK ((status = ANY (ARRAY['Not Started'::text, 'Assigned'::text, 'In Progress'::text, 'Submitted for Review'::text, 'Under Review'::text, 'Approved'::text, 'Verified'::text, 'Completed'::text, 'Blocked'::text, 'Rejected'::text, 'Revision Required'::text, 'Cancelled'::text, 'Review'::text, 'Needs Revision'::text, 'Deferred'::text])));
ALTER TABLE public.seo_studio_decisions DROP CONSTRAINT IF EXISTS seo_studio_decisions_decision_check;
ALTER TABLE public.seo_studio_decisions ADD CONSTRAINT seo_studio_decisions_decision_check CHECK ((decision = ANY (ARRAY['Reviewed'::text, 'Approved'::text, 'Verified'::text, 'Completed'::text, 'Rejected'::text, 'Revision Required'::text, 'Needs Revision'::text])));
CREATE OR REPLACE FUNCTION public.seo_studio_command(_action text, _data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE t public.seo_studio_tasks; next_status text; reason text; reviewer integer; checks jsonb; claim jsonb; BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 reason:=btrim(coalesce(_data->>'reason',''));
 PERFORM set_config('studio.change_reason',reason,true);
 PERFORM set_config('studio.evidence_checks','[]',true);
 IF _action NOT IN ('status','decision','deliverable') THEN RETURN public.seo_studio_private_v1_command(_action,_data); END IF;
 SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'studio_task_missing'; END IF;
 IF t.version IS DISTINCT FROM (_data->>'version')::integer THEN RAISE EXCEPTION 'studio_stale_version'; END IF;
 IF EXISTS(SELECT 1 FROM public.seo_studio_runs WHERE task_id=t.id AND status IN ('running','unknown')) THEN RAISE EXCEPTION 'studio_run_active'; END IF;
 IF _action='deliverable' THEN
  IF t.status='Cancelled' THEN RAISE EXCEPTION 'studio_transition_invalid'; END IF;
  IF length(btrim(coalesce(_data->>'deliverable','')))=0 THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
  UPDATE public.seo_studio_tasks SET deliverable=_data->>'deliverable',version=version+1,status='Submitted for Review' WHERE id=t.id RETURNING * INTO t;
  RETURN to_jsonb(t);
 END IF;
 IF length(reason) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'studio_reason_required'; END IF;
 IF _action='status' THEN
  next_status:=_data->>'status';
  IF next_status IS NULL OR NOT (CASE
   WHEN t.status='Not Started' THEN next_status IN ('Assigned','Blocked','Cancelled')
   WHEN t.status='Assigned' THEN next_status IN ('In Progress','Blocked','Cancelled')
   WHEN t.status='In Progress' THEN next_status IN ('Submitted for Review','Blocked','Cancelled')
   WHEN t.status IN ('Submitted for Review','Review') THEN next_status IN ('Under Review','Blocked','Cancelled')
   WHEN t.status='Under Review' THEN next_status IN ('Blocked','Cancelled')
   WHEN t.status IN ('Blocked','Rejected','Revision Required','Needs Revision') THEN next_status IN ('Assigned','In Progress','Revision Required','Cancelled')
   WHEN t.status IN ('Approved','Verified') THEN next_status='Cancelled'
   ELSE false END) THEN RAISE EXCEPTION 'studio_transition_invalid'; END IF;
  IF next_status='In Progress' AND EXISTS(SELECT 1 FROM unnest(t.dependencies) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND status='Completed')) THEN RAISE EXCEPTION 'studio_dependency_incomplete'; END IF;
  IF next_status IN ('Submitted for Review','Under Review') AND length(btrim(t.deliverable))=0 THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
 ELSE
  next_status:=_data->>'decision'; reviewer:=(_data->>'reviewer_agent')::integer;
  IF reviewer IS NULL OR reviewer NOT BETWEEN 1 AND 7 THEN RAISE EXCEPTION 'studio_reviewer_invalid'; END IF;
  IF next_status NOT IN ('Reviewed','Approved','Verified','Completed','Rejected','Revision Required') OR next_status IS NULL THEN RAISE EXCEPTION 'studio_decision_invalid'; END IF;
  IF length(btrim(t.deliverable))=0 THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
  IF next_status IN ('Approved','Verified','Completed','Rejected','Revision Required') AND reviewer<>1 THEN RAISE EXCEPTION 'studio_director_required'; END IF;
  IF next_status='Reviewed' THEN
   IF reviewer=t.agent THEN RAISE EXCEPTION 'studio_independent_review_required'; END IF;
   IF t.status NOT IN ('Submitted for Review','Under Review','Review') THEN RAISE EXCEPTION 'studio_review_required'; END IF;
  ELSIF next_status='Approved' THEN
   IF EXISTS(SELECT 1 FROM unnest(t.dependencies) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND status='Completed')) THEN RAISE EXCEPTION 'studio_dependency_incomplete'; END IF;
   IF t.priority IN ('P0','P1') AND NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Reviewed' AND reviewer_agent<>t.agent) THEN RAISE EXCEPTION 'studio_independent_review_required'; END IF;
   IF t.status<>'Under Review' THEN RAISE EXCEPTION 'studio_review_required'; END IF;
   checks:=_data->'evidence_checks';
   IF checks IS NULL OR jsonb_typeof(checks)<>'array' THEN RAISE EXCEPTION 'studio_evidence_review_required'; END IF;
   IF jsonb_array_length(checks) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'studio_evidence_review_required'; END IF;
   FOR claim IN SELECT value FROM jsonb_array_elements(checks) LOOP
    IF jsonb_typeof(claim)<>'object' OR length(btrim(coalesce(claim->>'claim','')))=0 OR coalesce(claim->>'classification','') NOT IN ('Verified fact','Third-party reported metric','Estimate','Hypothesis','Recommendation','Unverified assumption') THEN RAISE EXCEPTION 'studio_evidence_invalid'; END IF;
    IF claim->>'classification' IN ('Verified fact','Third-party reported metric') AND (coalesce(claim->>'source','') !~ '^https?://' OR coalesce(claim->>'collectedAt','') !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'studio_evidence_source_required'; END IF;
    IF claim->>'classification' IN ('Verified fact','Third-party reported metric') THEN PERFORM (claim->>'collectedAt')::date; END IF;
   END LOOP;
   PERFORM set_config('studio.evidence_checks',checks::text,true);
  ELSIF next_status='Verified' THEN
   IF t.status<>'Approved' OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved') THEN RAISE EXCEPTION 'studio_approval_required'; END IF;
   IF length(btrim(coalesce(_data->>'verification','')))=0 THEN RAISE EXCEPTION 'studio_verification_required'; END IF;
  ELSIF next_status='Completed' THEN
   IF NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved') THEN RAISE EXCEPTION 'studio_approval_required'; END IF;
   IF t.status<>'Verified' OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Verified' AND length(btrim(verification))>0) THEN RAISE EXCEPTION 'studio_verification_required'; END IF;
  ELSE
   IF t.status NOT IN ('Submitted for Review','Under Review','Review') THEN RAISE EXCEPTION 'studio_review_required'; END IF;
  END IF;
  INSERT INTO public.seo_studio_decisions(task_id,task_version,reviewer_agent,decision,reason,verification) VALUES(t.id,t.version,reviewer,next_status,reason,coalesce(_data->>'verification',''));
  IF next_status='Reviewed' THEN next_status:='Under Review'; END IF;
 END IF;
 UPDATE public.seo_studio_tasks SET status=next_status WHERE id=t.id;
 RETURN jsonb_build_object('saved',true);
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_command(_action text, _data jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_command(_action text, _data jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_finish_run(_id uuid, _output jsonb, _status text, _error text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE r public.seo_studio_runs; t public.seo_studio_tasks;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'studio_server_required'; END IF;
 IF _status NOT IN ('succeeded','failed','unknown') OR length(coalesce(_error,''))>1000 OR octet_length(coalesce(_output,'{}')::text)>60000 THEN RAISE EXCEPTION 'studio_invalid_output'; END IF;
 SELECT * INTO r FROM public.seo_studio_runs WHERE id=_id FOR UPDATE; IF NOT FOUND OR r.status<>'running' THEN RAISE EXCEPTION 'studio_run_not_running'; END IF;
 SELECT * INTO t FROM public.seo_studio_tasks WHERE id=r.task_id FOR UPDATE;
 IF t.version<>r.task_version THEN RAISE EXCEPTION 'studio_stale_version'; END IF;
 IF _status='succeeded' AND (jsonb_typeof(_output)<>'object' OR length(btrim(coalesce(_output->>'deliverable','')))=0) THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
 UPDATE public.seo_studio_runs SET output=_output,status=_status,error=coalesce(_error,'') WHERE id=_id;
 IF _status='succeeded' THEN UPDATE public.seo_studio_tasks SET deliverable=_output->>'deliverable',status='Review',version=version+1 WHERE id=t.id;
 ELSIF _status='failed' THEN UPDATE public.seo_studio_tasks SET status='Needs Revision' WHERE id=t.id; END IF;
 RETURN jsonb_build_object('saved',true);
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_finish_run(_id uuid, _output jsonb, _status text, _error text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_finish_run(_id uuid, _output jsonb, _status text, _error text) TO service_role;
CREATE OR REPLACE FUNCTION public.seo_studio_private_command(_action text, _data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE c public.seo_studio_campaigns; t public.seo_studio_tasks; r public.seo_studio_runs; rec public.seo_studio_records; v integer; dep uuid; ds uuid[]; k text; result jsonb;
BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 IF _action='campaign' THEN
  INSERT INTO public.seo_studio_campaigns(name,objective,country,language,priority) VALUES(btrim(_data->>'name'),btrim(_data->>'objective'),_data->>'country',btrim(_data->>'language'),_data->>'priority') RETURNING * INTO c; RETURN to_jsonb(c);
 ELSIF _action='settings' THEN
  IF length(btrim(coalesce(_data->>'owner_instruction','')))=0 THEN RAISE EXCEPTION 'studio_owner_instruction_required'; END IF;
  UPDATE public.seo_studio_settings SET execution_enabled=(_data->>'execution_enabled')::boolean,owner_instruction=_data->>'owner_instruction',updated_by=auth.uid() WHERE id; RETURN jsonb_build_object('saved',true);
 ELSIF _action='record' THEN
  SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio_campaign_missing'; END IF;
  k:=lower(btrim(_data->>'registry_key'));
  PERFORM pg_advisory_xact_lock(hashtextextended('studio-record:'||(_data->>'kind')||':'||k||':'||c.country||':'||c.language,0));
  SELECT coalesce(max(version),0)+1 INTO v FROM public.seo_studio_records WHERE kind=_data->>'kind' AND registry_key=_data->>'registry_key' AND country=c.country AND language=c.language;
  INSERT INTO public.seo_studio_records(campaign_id,kind,registry_key,country,language,version,body,reason) VALUES(c.id,_data->>'kind',k,c.country,c.language,v,_data->'body',btrim(_data->>'reason')) RETURNING * INTO rec; RETURN to_jsonb(rec);
 ELSIF _action='task' THEN
  SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio_campaign_missing'; END IF;
  ds:=ARRAY(SELECT jsonb_array_elements_text(coalesce(_data->'dependencies','[]'::jsonb))::uuid);
  IF cardinality(ds)>30 OR EXISTS(SELECT 1 FROM unnest(ds) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND campaign_id=c.id)) THEN RAISE EXCEPTION 'studio_dependency_invalid'; END IF;
  IF EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE campaign_id=c.id AND agent=(_data->>'agent')::integer AND lower(objective)=lower(btrim(_data->>'objective')) AND status NOT IN ('Rejected','Deferred')) THEN RAISE EXCEPTION 'studio_duplicate_assignment'; END IF;
  INSERT INTO public.seo_studio_tasks(campaign_id,objective,agent,priority,evidence,expected_deliverable,acceptance_criteria,dependencies) VALUES(c.id,btrim(_data->>'objective'),(_data->>'agent')::integer,_data->>'priority',coalesce(_data->>'evidence',''),btrim(_data->>'expected_deliverable'),btrim(_data->>'acceptance_criteria'),ds) RETURNING * INTO t; RETURN to_jsonb(t);
 ELSE
  SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio_task_missing'; END IF;
  IF t.version IS DISTINCT FROM (_data->>'version')::integer THEN RAISE EXCEPTION 'studio_stale_version'; END IF;
  IF _action='deliverable' THEN
   IF EXISTS(SELECT 1 FROM public.seo_studio_runs WHERE task_id=t.id AND status IN ('running','unknown')) THEN RAISE EXCEPTION 'studio_run_active'; END IF;
   UPDATE public.seo_studio_tasks SET deliverable=coalesce(_data->>'deliverable',''),version=version+1,status='Review' WHERE id=t.id RETURNING * INTO t; RETURN to_jsonb(t);
  ELSIF _action='decision' THEN
   IF length(btrim(coalesce(_data->>'reason','')))=0 THEN RAISE EXCEPTION 'studio_reason_required'; END IF;
   k:=_data->>'decision';
   IF k IN ('Approved','Completed') THEN
    IF length(btrim(t.deliverable))=0 THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
    IF EXISTS(SELECT 1 FROM unnest(t.dependencies) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND status='Completed')) THEN RAISE EXCEPTION 'studio_dependency_incomplete'; END IF;
    IF (_data->>'reviewer_agent')::integer IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'studio_director_required'; END IF;
    IF k='Approved' AND t.status<>'Review' THEN RAISE EXCEPTION 'studio_review_required'; END IF;
    IF k='Completed' AND (t.status<>'Approved' OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved')) THEN RAISE EXCEPTION 'studio_approval_required'; END IF;
    IF k='Completed' AND length(btrim(coalesce(_data->>'verification','')))=0 THEN RAISE EXCEPTION 'studio_verification_required'; END IF;
   END IF;
   IF k='Reviewed' AND (_data->>'reviewer_agent')::integer=t.agent THEN RAISE EXCEPTION 'studio_independent_review_required'; END IF;
   INSERT INTO public.seo_studio_decisions(task_id,task_version,reviewer_agent,decision,reason,verification) VALUES(t.id,t.version,(_data->>'reviewer_agent')::integer,k,_data->>'reason',coalesce(_data->>'verification',''));
   IF k<>'Reviewed' THEN UPDATE public.seo_studio_tasks SET status=k WHERE id=t.id; END IF;
   RETURN jsonb_build_object('saved',true);
  ELSIF _action='status' THEN
   k:=_data->>'status'; IF k NOT IN ('Not Started','Assigned','In Progress','Blocked','Deferred','Review') THEN RAISE EXCEPTION 'studio_status_invalid'; END IF;
   IF EXISTS(SELECT 1 FROM public.seo_studio_runs WHERE task_id=t.id AND status IN ('running','unknown')) THEN RAISE EXCEPTION 'studio_run_active'; END IF;
   IF k='Review' AND length(btrim(t.deliverable))=0 THEN RAISE EXCEPTION 'studio_deliverable_required'; END IF;
   UPDATE public.seo_studio_tasks SET status=k,version=version+1 WHERE id=t.id; RETURN jsonb_build_object('saved',true);
  ELSIF _action='begin_run' THEN
   SELECT * INTO r FROM public.seo_studio_runs WHERE id=(_data->>'run_id')::uuid;
   IF FOUND THEN RAISE EXCEPTION 'studio_run_already_started'; END IF;
   IF NOT (SELECT execution_enabled FROM public.seo_studio_settings WHERE id) THEN RAISE EXCEPTION 'studio_execution_disabled'; END IF;
   IF t.status NOT IN ('Assigned','In Progress','Revision Required') THEN RAISE EXCEPTION 'studio_task_not_runnable'; END IF;
   IF EXISTS(SELECT 1 FROM unnest(t.dependencies) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND status='Completed')) THEN RAISE EXCEPTION 'studio_dependency_incomplete'; END IF;
   INSERT INTO public.seo_studio_runs(id,task_id,agent,task_version,inputs,model) VALUES((_data->>'run_id')::uuid,t.id,t.agent,t.version,jsonb_build_object('task',to_jsonb(t),'campaign',(SELECT to_jsonb(x) FROM public.seo_studio_campaigns x WHERE x.id=t.campaign_id)),'openai/gpt-6.1-sol') RETURNING * INTO r;
   UPDATE public.seo_studio_tasks SET status='In Progress' WHERE id=t.id; RETURN to_jsonb(r);
  ELSE RAISE EXCEPTION 'studio_action_invalid'; END IF;
 END IF;
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_private_command(_action text, _data jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_private_dispatch(_action text, _data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  IF t.agent<>7 OR t.status NOT IN ('Approved','Verified','Completed') OR NOT EXISTS(SELECT 1 FROM public.seo_studio_decisions WHERE task_id=t.id AND task_version=t.version AND decision='Approved') THEN RAISE EXCEPTION 'studio_approved_writer_required'; END IF;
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
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_private_dispatch(_action text, _data jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_private_v1_command(_action text, _data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE c public.seo_studio_campaigns; ids uuid[]:='{}'; deps uuid[]; i integer; task_objective text; deliverable text; t jsonb;
BEGIN
 PERFORM public.seo_private_require_admin();
 IF _data IS NULL OR jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'studio_invalid_input'; END IF;
 IF _action<>'pipeline' THEN RETURN public.seo_studio_private_dispatch(_action,_data); END IF;
 SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'studio_campaign_missing'; END IF;
 IF EXISTS(SELECT 1 FROM public.seo_studio_tasks x WHERE x.campaign_id=c.id AND x.objective LIKE '[Department pipeline]%' AND x.status NOT IN ('Rejected','Deferred')) THEN RAISE EXCEPTION 'studio_duplicate_assignment'; END IF;
 FOREACH i IN ARRAY ARRAY[2,3,4,5,7,6,1] LOOP
  CASE i
   WHEN 2 THEN task_objective:='Country-wise keyword and intent research';deliverable:='Dated keyword clusters, intent, metrics or unavailable labels, ownership risks';deps:='{}';
   WHEN 3 THEN task_objective:='Competitor intelligence and content gaps';deliverable:='Source-dated competitor pages, verified or unavailable metrics, useful gaps';deps:='{}';
   WHEN 4 THEN task_objective:='Architecture and central keyword URL ownership';deliverable:='Existing inventory, overlap review, primary URLs, linking and migration risks';deps:=ARRAY[ids[1],ids[2]];
   WHEN 5 THEN task_objective:='Content strategy and approved brief recommendations';deliverable:='Market-specific briefs, intent, verified product claims, editorial priorities';deps:=ARRAY[ids[3]];
   WHEN 7 THEN task_objective:='Complete content drafts from reviewed briefs';deliverable:='Full landing/blog copy, metadata, headings, FAQs, links, CTAs, localization';deps:=ARRAY[ids[4]];
   WHEN 6 THEN task_objective:='Independent content and technical audit';deliverable:='Evidence-dated validation, severity, protected features, acceptance tests, rollback';deps:=ARRAY[ids[5],ids[3]];
   WHEN 1 THEN task_objective:='Director consolidation and final Site Kit';deliverable:='Resolve reviewed recommendations, exact-version decisions, Site Kit, blockers and owner actions';deps:=ids;
  END CASE;
  t:=public.seo_studio_private_command('task',jsonb_build_object('campaign_id',c.id,'objective','[Department pipeline] '||task_objective||': '||c.objective,'agent',i,'priority',c.priority,'evidence','Campaign evidence and shared records must be reviewed; missing sources/metrics are unavailable. No execution authorized by assignment.','expected_deliverable',deliverable,'acceptance_criteria','Complete usable deliverable; sources and collection dates; no invented metrics/claims; central ownership and locale checked; independent specialist review where complex; Director approval and documented acceptance verification before completion.','dependencies',to_jsonb(deps)));
  ids:=array_append(ids,(t->>'id')::uuid);
 END LOOP;
 RETURN jsonb_build_object('taskIds',to_jsonb(ids));
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_private_v1_command(_action text, _data jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_registry(_page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb;
BEGIN
 IF public.current_user_has_role('admin') IS DISTINCT FROM true THEN RAISE EXCEPTION 'seo_admin_required'; END IF;
 IF _page IS NULL OR _page<0 OR _page>10000 THEN RAISE EXCEPTION 'studio_page_invalid'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO result FROM (SELECT * FROM (SELECT DISTINCT ON (kind,registry_key,country,language) * FROM public.seo_studio_records ORDER BY kind,registry_key,country,language,version DESC) latest ORDER BY created_at DESC,id LIMIT 51 OFFSET _page*50) x;
 RETURN result;
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_registry(_page integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_registry(_page integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_snapshot(_campaign uuid DEFAULT NULL::uuid, _page integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE result jsonb; offst integer;
BEGIN
 PERFORM public.seo_private_require_admin(); IF _page IS NULL OR _page<0 OR _page>10000 THEN RAISE EXCEPTION 'studio_page_invalid'; END IF; offst:=_page*50;
 SELECT jsonb_build_object('campaigns',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM public.seo_studio_campaigns ORDER BY created_at DESC,id LIMIT 51 OFFSET offst) x),'[]'),
 'tasks',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM public.seo_studio_tasks WHERE campaign_id=_campaign ORDER BY created_at DESC,id LIMIT 51 OFFSET offst) x),'[]'),
 'runs',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT r.* FROM public.seo_studio_runs r JOIN public.seo_studio_tasks t ON t.id=r.task_id WHERE t.campaign_id=_campaign ORDER BY r.created_at DESC,r.id LIMIT 51 OFFSET offst) x),'[]'),
 'records',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM public.seo_studio_records WHERE campaign_id=_campaign ORDER BY created_at DESC,id LIMIT 51 OFFSET offst) x),'[]'),
 'decisions',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT d.* FROM public.seo_studio_decisions d JOIN public.seo_studio_tasks t ON t.id=d.task_id WHERE t.campaign_id=_campaign ORDER BY d.created_at DESC,d.id LIMIT 51 OFFSET offst) x),'[]'),
 'settings',(SELECT to_jsonb(x) FROM public.seo_studio_settings x WHERE id),
 'counts',jsonb_build_object('campaigns',(SELECT count(*) FROM public.seo_studio_campaigns WHERE status<>'Completed'),'runs',(SELECT count(*) FROM public.seo_studio_runs),'completed',(SELECT count(*) FROM public.seo_studio_tasks WHERE status='Completed'),'review',(SELECT count(*) FROM public.seo_studio_tasks WHERE status='Review'))) INTO result; RETURN result;
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_snapshot(_campaign uuid, _page integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_snapshot(_campaign uuid, _page integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_task_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE c public.seo_studio_campaigns; v integer; actor uuid; prior jsonb; BEGIN
 NEW.updated_at:=now();
 IF NEW.status='Review' THEN NEW.status:='Submitted for Review'; END IF;
 IF NEW.status='Needs Revision' THEN NEW.status:='Revision Required'; END IF;
 IF NEW.status='Deferred' THEN NEW.status:='Cancelled'; END IF;
 SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=NEW.campaign_id;
 actor:=auth.uid();
 IF actor IS NULL THEN SELECT created_by INTO actor FROM public.seo_studio_runs WHERE task_id=NEW.id ORDER BY created_at DESC,id LIMIT 1; END IF;
 actor:=coalesce(actor,NEW.created_by);
 IF TG_OP='UPDATE' THEN prior:=to_jsonb(OLD); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('studio-history:'||NEW.id,0));
 SELECT coalesce(max(version),0)+1 INTO v FROM public.seo_studio_records WHERE kind='knowledge' AND registry_key='task-history:'||NEW.id AND country=c.country AND language=c.language;
 INSERT INTO public.seo_studio_records(campaign_id,kind,registry_key,country,language,version,body,reason,created_by)
 VALUES(c.id,'knowledge','task-history:'||NEW.id,c.country,c.language,v,jsonb_build_object('task',to_jsonb(NEW),'previous',prior,'actor',actor,'timestamp',clock_timestamp(),'evidenceChecks',coalesce(nullif(current_setting('studio.evidence_checks',true),'')::jsonb,'[]'::jsonb)),left(coalesce(nullif(current_setting('studio.change_reason',true),''),'Task creation or saved specialist result'),4000),actor);
 RETURN NEW;
END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_task_history() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.seo_studio_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$ BEGIN NEW.updated_at=now(); RETURN NEW; END $function$
;
REVOKE ALL ON FUNCTION public.seo_studio_touch() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS studio_task_history ON public.seo_studio_tasks;
CREATE TRIGGER studio_task_history BEFORE INSERT OR UPDATE ON public.seo_studio_tasks FOR EACH ROW EXECUTE FUNCTION seo_studio_task_history();
DROP TRIGGER IF EXISTS studio_task_touch ON public.seo_studio_tasks;
CREATE TRIGGER studio_task_touch BEFORE UPDATE ON public.seo_studio_tasks FOR EACH ROW EXECUTE FUNCTION seo_studio_touch();
