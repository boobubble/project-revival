-- yaarzo-seo-studio
CREATE TABLE public.seo_studio_campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160), objective text NOT NULL CHECK(length(objective) BETWEEN 1 AND 8000), country text NOT NULL CHECK(country IN ('IN','PK','US','GB','CA','AU')), language text NOT NULL CHECK(length(language) BETWEEN 1 AND 40), priority text NOT NULL CHECK(priority IN ('P0','P1','P2','P3')), status text NOT NULL DEFAULT 'Not Started' CHECK(status IN ('Not Started','Assigned','In Progress','Review','Approved','Completed','Blocked','Rejected','Needs Revision','Deferred')), created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.seo_studio_campaigns FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_campaigns TO authenticated; GRANT ALL ON public.seo_studio_campaigns TO service_role;
ALTER TABLE public.seo_studio_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_campaign_admin ON public.seo_studio_campaigns FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
CREATE TABLE public.seo_studio_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES public.seo_studio_campaigns(id), objective text NOT NULL CHECK(length(objective) BETWEEN 1 AND 8000), agent integer NOT NULL CHECK(agent BETWEEN 1 AND 7), priority text NOT NULL CHECK(priority IN ('P0','P1','P2','P3')), evidence text NOT NULL DEFAULT '' CHECK(length(evidence)<=20000), expected_deliverable text NOT NULL CHECK(length(expected_deliverable) BETWEEN 1 AND 8000), acceptance_criteria text NOT NULL CHECK(length(acceptance_criteria) BETWEEN 1 AND 8000), dependencies uuid[] NOT NULL DEFAULT '{}', deliverable text NOT NULL DEFAULT '' CHECK(length(deliverable)<=60000), status text NOT NULL DEFAULT 'Assigned' CHECK(status IN ('Not Started','Assigned','In Progress','Review','Approved','Completed','Blocked','Rejected','Needs Revision','Deferred')), version integer NOT NULL DEFAULT 1, created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.seo_studio_tasks FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_tasks TO authenticated; GRANT ALL ON public.seo_studio_tasks TO service_role;
ALTER TABLE public.seo_studio_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_task_admin ON public.seo_studio_tasks FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
CREATE TABLE public.seo_studio_runs (id uuid PRIMARY KEY, task_id uuid NOT NULL REFERENCES public.seo_studio_tasks(id), agent integer NOT NULL CHECK(agent BETWEEN 1 AND 7), task_version integer NOT NULL, inputs jsonb NOT NULL, output jsonb, model text NOT NULL, status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','succeeded','failed','unknown')), error text NOT NULL DEFAULT '', created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.seo_studio_runs FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_runs TO authenticated; GRANT ALL ON public.seo_studio_runs TO service_role;
ALTER TABLE public.seo_studio_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_run_admin ON public.seo_studio_runs FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
CREATE UNIQUE INDEX studio_one_running_task ON public.seo_studio_runs(task_id) WHERE status IN ('running','unknown');
CREATE TABLE public.seo_studio_records (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES public.seo_studio_campaigns(id), kind text NOT NULL CHECK(kind IN ('keyword','competitor','url','brief','audit','knowledge','performance','site_plan','site_kit')), registry_key text NOT NULL CHECK(length(registry_key) BETWEEN 1 AND 200), country text NOT NULL, language text NOT NULL, version integer NOT NULL, body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=60000), reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 4000), created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,registry_key,country,language,version));
REVOKE ALL ON public.seo_studio_records FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_records TO authenticated; GRANT ALL ON public.seo_studio_records TO service_role;
ALTER TABLE public.seo_studio_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_record_admin ON public.seo_studio_records FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
CREATE TABLE public.seo_studio_decisions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid NOT NULL REFERENCES public.seo_studio_tasks(id), task_version integer NOT NULL, reviewer_agent integer NOT NULL CHECK(reviewer_agent BETWEEN 1 AND 7), decision text NOT NULL CHECK(decision IN ('Approved','Rejected','Needs Revision','Completed','Reviewed')), reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 4000), verification text NOT NULL DEFAULT '' CHECK(length(verification)<=8000), created_by uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.seo_studio_decisions FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_decisions TO authenticated; GRANT ALL ON public.seo_studio_decisions TO service_role;
ALTER TABLE public.seo_studio_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_decision_admin ON public.seo_studio_decisions FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
CREATE TABLE public.seo_studio_settings (id boolean PRIMARY KEY DEFAULT true CHECK(id), execution_enabled boolean NOT NULL DEFAULT false, owner_instruction text NOT NULL DEFAULT '', updated_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.seo_studio_settings FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.seo_studio_settings TO authenticated; GRANT ALL ON public.seo_studio_settings TO service_role;
ALTER TABLE public.seo_studio_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY studio_settings_admin ON public.seo_studio_settings FOR SELECT TO authenticated USING (public.current_user_has_role('admin'));
INSERT INTO public.seo_studio_settings(id) VALUES(true);
CREATE INDEX studio_campaign_date ON public.seo_studio_campaigns(created_at DESC,id);
CREATE INDEX studio_task_campaign ON public.seo_studio_tasks(campaign_id,created_at DESC,id);
CREATE INDEX studio_run_task ON public.seo_studio_runs(task_id,created_at DESC,id);
CREATE INDEX studio_record_campaign ON public.seo_studio_records(campaign_id,created_at DESC,id);
CREATE INDEX studio_decision_task ON public.seo_studio_decisions(task_id,created_at DESC,id);
CREATE FUNCTION public.seo_studio_touch() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TRIGGER studio_campaign_touch BEFORE UPDATE ON public.seo_studio_campaigns FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER studio_task_touch BEFORE UPDATE ON public.seo_studio_tasks FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER studio_run_touch BEFORE UPDATE ON public.seo_studio_runs FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER studio_settings_touch BEFORE UPDATE ON public.seo_studio_settings FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER studio_record_immutable BEFORE UPDATE OR DELETE ON public.seo_studio_records FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER studio_decision_immutable BEFORE UPDATE OR DELETE ON public.seo_studio_decisions FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
REVOKE ALL ON FUNCTION public.seo_studio_touch() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.seo_studio_command(_action text,_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
  SELECT coalesce(max(version),0)+1 INTO v FROM public.seo_studio_records WHERE kind=_data->>'kind' AND registry_key=k AND country=c.country AND language=c.language;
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
   IF t.status NOT IN ('Assigned','In Progress','Needs Revision') THEN RAISE EXCEPTION 'studio_task_not_runnable'; END IF;
   IF EXISTS(SELECT 1 FROM unnest(t.dependencies) d WHERE NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks WHERE id=d AND status='Completed')) THEN RAISE EXCEPTION 'studio_dependency_incomplete'; END IF;
   INSERT INTO public.seo_studio_runs(id,task_id,agent,task_version,inputs,model) VALUES((_data->>'run_id')::uuid,t.id,t.agent,t.version,jsonb_build_object('task',to_jsonb(t),'campaign',(SELECT to_jsonb(x) FROM public.seo_studio_campaigns x WHERE x.id=t.campaign_id)),'openai/gpt-6.1-sol') RETURNING * INTO r;
   UPDATE public.seo_studio_tasks SET status='In Progress' WHERE id=t.id; RETURN to_jsonb(r);
  ELSE RAISE EXCEPTION 'studio_action_invalid'; END IF;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.seo_studio_command(text,jsonb) TO authenticated;
CREATE FUNCTION public.seo_studio_finish_run(_id uuid,_output jsonb,_status text,_error text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_finish_run(uuid,jsonb,text,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.seo_studio_finish_run(uuid,jsonb,text,text) TO service_role;
CREATE FUNCTION public.seo_studio_snapshot(_campaign uuid DEFAULT NULL,_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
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
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_snapshot(uuid,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.seo_studio_snapshot(uuid,integer) TO authenticated;