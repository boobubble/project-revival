-- yaarzo-keyword-module
CREATE TABLE public.seo_keyword_clusters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES public.seo_studio_campaigns(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160), primary_keyword text NOT NULL, topic text NOT NULL, audience text NOT NULL,
 intent text NOT NULL, content_type text NOT NULL, recommended_url text NOT NULL DEFAULT '', priority text NOT NULL DEFAULT 'P2',
 reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.seo_keyword_clusters FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.seo_keyword_clusters TO authenticated; GRANT ALL ON public.seo_keyword_clusters TO service_role;
ALTER TABLE public.seo_keyword_clusters ENABLE ROW LEVEL SECURITY;
CREATE POLICY keyword_clusters_admin ON public.seo_keyword_clusters FOR SELECT TO authenticated USING(public.current_user_has_role('admin'));
CREATE TABLE public.seo_keywords (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES public.seo_studio_campaigns(id),
 keyword text NOT NULL CHECK(length(btrim(keyword)) BETWEEN 1 AND 200), country text NOT NULL, language text NOT NULL,
 intent text NOT NULL CHECK(intent IN ('informational','commercial','transactional','navigational')),
 discovery text NOT NULL DEFAULT 'related' CHECK(discovery IN ('related','long-tail','question','commercial','transactional','informational','competitor')),
 topic text NOT NULL, audience text NOT NULL, priority text NOT NULL CHECK(priority IN ('P0','P1','P2','P3')),
 metrics jsonb NOT NULL DEFAULT '{}', evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='array'),
 source text NOT NULL, researched_at date NOT NULL, verification text NOT NULL DEFAULT 'unverified' CHECK(verification IN ('unverified','provider-reported','verified')),
 competitor text NOT NULL DEFAULT '', opportunity text NOT NULL DEFAULT '',
 task_id uuid REFERENCES public.seo_studio_tasks(id), task_version integer, run_id uuid REFERENCES public.seo_studio_runs(id),
 version integer NOT NULL DEFAULT 1, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','approved','rejected')),
 reviewed_by uuid, review_reason text NOT NULL DEFAULT '', reviewed_at timestamptz,
 cluster_id uuid REFERENCES public.seo_keyword_clusters(id), cluster_role text NOT NULL DEFAULT 'secondary' CHECK(cluster_role IN ('primary','secondary','supporting','question')),
 target_url text NOT NULL DEFAULT '', cms_content_id uuid REFERENCES public.seo_contents(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(campaign_id,keyword,country,language)
);
REVOKE ALL ON public.seo_keywords FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.seo_keywords TO authenticated; GRANT ALL ON public.seo_keywords TO service_role;
ALTER TABLE public.seo_keywords ENABLE ROW LEVEL SECURITY;
CREATE POLICY keywords_admin ON public.seo_keywords FOR SELECT TO authenticated USING(public.current_user_has_role('admin'));
CREATE TABLE public.seo_keyword_rankings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), keyword_id uuid NOT NULL REFERENCES public.seo_keywords(id), target_url text NOT NULL,
 engine text NOT NULL CHECK(engine IN ('Google','Bing')), country text NOT NULL, device text NOT NULL CHECK(device IN ('desktop','mobile')),
 position numeric NOT NULL CHECK(position>=1), observed_at date NOT NULL CHECK(observed_at<=CURRENT_DATE), provider text NOT NULL CHECK(length(btrim(provider))>0),
 source_url text NOT NULL CHECK(source_url ~ '^https://'), evidence text NOT NULL CHECK(length(btrim(evidence))>0),
 verified_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.seo_keyword_rankings FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.seo_keyword_rankings TO authenticated; GRANT ALL ON public.seo_keyword_rankings TO service_role;
ALTER TABLE public.seo_keyword_rankings ENABLE ROW LEVEL SECURITY;
CREATE POLICY keyword_rankings_admin ON public.seo_keyword_rankings FOR SELECT TO authenticated USING(public.current_user_has_role('admin'));
CREATE TABLE public.seo_keyword_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL REFERENCES public.seo_studio_campaigns(id),
 keyword_id uuid REFERENCES public.seo_keywords(id), action text NOT NULL, version integer NOT NULL, snapshot jsonb NOT NULL,
 actor uuid NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.seo_keyword_history FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.seo_keyword_history TO authenticated; GRANT ALL ON public.seo_keyword_history TO service_role;
ALTER TABLE public.seo_keyword_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY keyword_history_admin ON public.seo_keyword_history FOR SELECT TO authenticated USING(public.current_user_has_role('admin'));
CREATE INDEX keyword_campaign_idx ON public.seo_keywords(campaign_id,status,priority);
CREATE INDEX keyword_task_idx ON public.seo_keywords(task_id); CREATE INDEX keyword_run_idx ON public.seo_keywords(run_id);
CREATE INDEX keyword_cluster_idx ON public.seo_keywords(cluster_id); CREATE INDEX keyword_cms_idx ON public.seo_keywords(cms_content_id);
CREATE INDEX keyword_ownership_idx ON public.seo_keywords(lower(keyword),country,language) WHERE status='approved';
CREATE INDEX cluster_campaign_idx ON public.seo_keyword_clusters(campaign_id);
CREATE INDEX ranking_keyword_date_idx ON public.seo_keyword_rankings(keyword_id,observed_at DESC);
CREATE INDEX keyword_history_campaign_idx ON public.seo_keyword_history(campaign_id,created_at DESC);
CREATE INDEX keyword_history_keyword_idx ON public.seo_keyword_history(keyword_id);
CREATE TRIGGER keyword_touch BEFORE UPDATE ON public.seo_keywords FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER keyword_cluster_touch BEFORE UPDATE ON public.seo_keyword_clusters FOR EACH ROW EXECUTE FUNCTION public.seo_studio_touch();
CREATE TRIGGER keyword_history_immutable BEFORE UPDATE OR DELETE ON public.seo_keyword_history FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE TRIGGER keyword_rank_immutable BEFORE UPDATE OR DELETE ON public.seo_keyword_rankings FOR EACH ROW EXECUTE FUNCTION public.seo_private_block_mutation();
CREATE FUNCTION public.seo_keyword_command(_action text,_data jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE uid uuid; c public.seo_studio_campaigns; k public.seo_keywords; cl public.seo_keyword_clusters; t public.seo_studio_tasks;
 item jsonb; metric jsonb; field text; ident uuid; target text; result jsonb:='[]';
BEGIN
 uid:=public.seo_private_require_admin();
 IF jsonb_typeof(_data)<>'object' OR octet_length(_data::text)>100000 THEN RAISE EXCEPTION 'keyword_invalid_input'; END IF;
 SELECT * INTO c FROM public.seo_studio_campaigns WHERE id=(_data->>'campaign_id')::uuid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'keyword_campaign_required'; END IF;
 IF length(btrim(coalesce(_data->>'reason','')))=0 THEN RAISE EXCEPTION 'keyword_reason_required'; END IF;
 IF _action='import' THEN
  IF jsonb_typeof(_data->'keywords')<>'array' OR jsonb_array_length(_data->'keywords') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'keyword_batch_invalid'; END IF;
  IF nullif(_data->>'task_id','') IS NOT NULL THEN
   SELECT * INTO t FROM public.seo_studio_tasks WHERE id=(_data->>'task_id')::uuid;
   IF NOT FOUND OR t.campaign_id<>c.id OR t.agent NOT IN (2,3) OR t.version<>(_data->>'task_version')::integer THEN RAISE EXCEPTION 'keyword_task_mismatch'; END IF;
  END IF;
  IF nullif(_data->>'run_id','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.seo_studio_runs r WHERE r.id=(_data->>'run_id')::uuid AND r.task_id=t.id AND r.task_version=t.version AND r.status='succeeded') THEN RAISE EXCEPTION 'keyword_run_mismatch'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(_data->'keywords') LOOP
   IF (item->>'researched_at')::date>CURRENT_DATE OR length(btrim(item->>'source'))=0 OR jsonb_typeof(item->'evidence')<>'array' OR jsonb_array_length(item->'evidence')=0 THEN RAISE EXCEPTION 'keyword_evidence_required'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(item->'evidence') e WHERE coalesce(e->>'url','') !~ '^https://' OR coalesce(e->>'retrieved_at','')='' OR coalesce(e->>'note','')='') THEN RAISE EXCEPTION 'keyword_evidence_required'; END IF;
   FOR field,metric IN SELECT key,value FROM jsonb_each(coalesce(item->'metrics','{}')) LOOP
    IF field NOT IN ('volume','difficulty','cpc','competition','serp_features') OR coalesce(metric->>'classification','') NOT IN ('provider-reported','estimate') OR coalesce(metric->>'provider','')='' OR coalesce(metric->>'source_url','') !~ '^https://' OR coalesce(metric->>'date','')='' OR NOT(metric ? 'value') THEN RAISE EXCEPTION 'keyword_metric_provenance_required'; END IF;
   END LOOP;
   INSERT INTO public.seo_keywords(campaign_id,keyword,country,language,intent,discovery,topic,audience,priority,metrics,evidence,source,researched_at,competitor,opportunity,task_id,task_version,run_id)
   VALUES(c.id,btrim(item->>'keyword'),c.country,c.language,item->>'intent',coalesce(item->>'discovery','related'),item->>'topic',item->>'audience',item->>'priority',coalesce(item->'metrics','{}'),item->'evidence',item->>'source',(item->>'researched_at')::date,coalesce(item->>'competitor',''),coalesce(item->>'opportunity',''),t.id,t.version,nullif(_data->>'run_id','')::uuid) RETURNING * INTO k;
   INSERT INTO public.seo_keyword_history(campaign_id,keyword_id,action,version,snapshot,actor,reason) VALUES(c.id,k.id,'import',k.version,to_jsonb(k),uid,_data->>'reason');
   result:=result||jsonb_build_array(to_jsonb(k));
  END LOOP;
  RETURN result;
 ELSIF _action='cluster' THEN
  INSERT INTO public.seo_keyword_clusters(campaign_id,name,primary_keyword,topic,audience,intent,content_type,recommended_url,priority,reason)
  VALUES(c.id,_data->>'name',_data->>'primary_keyword',_data->>'topic',_data->>'audience',_data->>'intent',_data->>'content_type',coalesce(_data->>'recommended_url',''),_data->>'priority',_data->>'reason') RETURNING * INTO cl;
  INSERT INTO public.seo_keyword_history(campaign_id,action,version,snapshot,actor,reason) VALUES(c.id,'cluster',1,to_jsonb(cl),uid,_data->>'reason'); RETURN to_jsonb(cl);
 END IF;
 SELECT * INTO k FROM public.seo_keywords WHERE id=(_data->>'id')::uuid AND campaign_id=c.id FOR UPDATE;
 IF NOT FOUND OR k.version<>(_data->>'version')::integer THEN RAISE EXCEPTION 'keyword_stale_version'; END IF;
 IF _action='submit' THEN
  IF k.status NOT IN ('draft','rejected') THEN RAISE EXCEPTION 'keyword_invalid_transition'; END IF; k.status:='in_review';
 ELSIF _action='review' THEN
  IF k.status<>'in_review' OR coalesce((_data->>'reviewer_agent')::integer,0)<>1 OR _data->>'decision' NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'keyword_director_review_required'; END IF;
  k.status:=_data->>'decision'; k.reviewed_by:=uid; k.review_reason:=_data->>'reason'; k.reviewed_at:=now();
  IF k.task_id IS NOT NULL AND k.status='approved' AND NOT EXISTS(SELECT 1 FROM public.seo_studio_tasks st JOIN public.seo_studio_decisions d ON d.task_id=st.id AND d.task_version=st.version WHERE st.id=k.task_id AND st.version=k.task_version AND d.reviewer_agent=1 AND d.decision='Approved') THEN RAISE EXCEPTION 'keyword_task_approval_required'; END IF;
  k.verification:=coalesce(_data->>'verification','unverified');
 ELSIF _action='map' THEN
  IF k.status<>'approved' THEN RAISE EXCEPTION 'keyword_approved_required'; END IF;
  target:=_data->>'target_url';
  IF target NOT IN ('/','/chatroom','/games','/blog') AND NOT EXISTS(SELECT 1 FROM public.seo_contents co WHERE co.id=nullif(_data->>'cms_content_id','')::uuid AND co.status<>'archived' AND (CASE WHEN co.content_type='blog_post' THEN '/blog/' ELSE '/' END)||co.slug=target) THEN RAISE EXCEPTION 'keyword_target_invalid'; END IF;
  IF EXISTS(SELECT 1 FROM public.seo_keywords other WHERE other.id<>k.id AND other.status='approved' AND lower(other.keyword)=lower(k.keyword) AND other.country=k.country AND other.language=k.language AND other.target_url<>'' AND other.target_url<>target) THEN RAISE EXCEPTION 'keyword_cannibalization'; END IF;
  k.target_url:=target; k.cms_content_id:=nullif(_data->>'cms_content_id','')::uuid;
 ELSIF _action='assign_cluster' THEN
  IF k.status<>'approved' THEN RAISE EXCEPTION 'keyword_approved_required'; END IF;
  SELECT * INTO cl FROM public.seo_keyword_clusters WHERE id=(_data->>'cluster_id')::uuid AND campaign_id=c.id;
  IF NOT FOUND OR cl.intent<>k.intent OR lower(cl.topic)<>lower(k.topic) OR lower(cl.audience)<>lower(k.audience) THEN RAISE EXCEPTION 'keyword_unrelated_cluster'; END IF;
  IF _data->>'cluster_role'='primary' AND (lower(cl.primary_keyword)<>lower(k.keyword) OR EXISTS(SELECT 1 FROM public.seo_keywords WHERE cluster_id=cl.id AND cluster_role='primary' AND id<>k.id)) THEN RAISE EXCEPTION 'keyword_cluster_primary_invalid'; END IF;
  k.cluster_id:=cl.id; k.cluster_role:=_data->>'cluster_role';
 ELSIF _action='ranking' THEN
  IF k.status<>'approved' OR k.target_url='' THEN RAISE EXCEPTION 'keyword_mapping_required'; END IF;
  INSERT INTO public.seo_keyword_rankings(keyword_id,target_url,engine,country,device,position,observed_at,provider,source_url,evidence,verified_by)
  VALUES(k.id,k.target_url,_data->>'engine',k.country,_data->>'device',(_data->>'position')::numeric,(_data->>'observed_at')::date,_data->>'provider',_data->>'source_url',_data->>'evidence',uid) RETURNING id INTO ident;
  INSERT INTO public.seo_keyword_history(campaign_id,keyword_id,action,version,snapshot,actor,reason) VALUES(c.id,k.id,_action,k.version,_data||jsonb_build_object('ranking_id',ident),uid,_data->>'reason'); RETURN jsonb_build_object('id',ident);
 ELSE RAISE EXCEPTION 'keyword_action_invalid'; END IF;
 UPDATE public.seo_keywords SET status=k.status,reviewed_by=k.reviewed_by,review_reason=k.review_reason,reviewed_at=k.reviewed_at,verification=k.verification,target_url=k.target_url,cms_content_id=k.cms_content_id,cluster_id=k.cluster_id,cluster_role=k.cluster_role,version=k.version+1 WHERE id=k.id RETURNING * INTO k;
 INSERT INTO public.seo_keyword_history(campaign_id,keyword_id,action,version,snapshot,actor,reason) VALUES(c.id,k.id,_action,k.version,to_jsonb(k),uid,_data->>'reason'); RETURN to_jsonb(k);
END $$;
REVOKE ALL ON FUNCTION public.seo_keyword_command(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.seo_keyword_command(text,jsonb) TO authenticated;
CREATE FUNCTION public.seo_keyword_snapshot(_campaign uuid DEFAULT NULL,_search text DEFAULT '',_status text DEFAULT '',_page integer DEFAULT 0,_intent text DEFAULT '',_priority text DEFAULT '',_country text DEFAULT '',_sort text DEFAULT 'newest',_section text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE output jsonb;
BEGIN
 PERFORM public.seo_private_require_admin();
 WITH filtered AS (SELECT k.* FROM public.seo_keywords k WHERE (_campaign IS NULL OR campaign_id=_campaign) AND keyword ILIKE '%'||left(_search,200)||'%' AND (_status='' OR status=_status) AND (_intent='' OR intent=_intent) AND (_priority='' OR priority=_priority) AND (_country='' OR country=_country) AND (_section<>'competitor-keywords' OR competitor<>'') AND (_section<>'keyword-opportunities' OR opportunity<>''))
 SELECT jsonb_build_object('keywords',coalesce((SELECT jsonb_agg(to_jsonb(page)) FROM (SELECT * FROM filtered ORDER BY CASE WHEN _sort='keyword' THEN keyword END ASC,CASE WHEN _sort='priority' THEN priority END ASC,created_at DESC,id LIMIT 50 OFFSET least(greatest(_page,0),10000)*50) page),'[]'::jsonb),'total',(SELECT count(*) FROM filtered)) INTO output;
 RETURN output||jsonb_build_object(
 'campaigns',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM public.seo_studio_campaigns ORDER BY created_at DESC LIMIT 100) x),'[]'::jsonb),
 'clusters',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT cl.*, (SELECT count(*) FROM public.seo_keywords WHERE cluster_id=cl.id) member_count FROM public.seo_keyword_clusters cl WHERE _campaign IS NULL OR campaign_id=_campaign ORDER BY created_at DESC LIMIT 100) x),'[]'::jsonb),
 'rankings',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT r.*,k.keyword FROM public.seo_keyword_rankings r JOIN public.seo_keywords k ON k.id=r.keyword_id WHERE _campaign IS NULL OR k.campaign_id=_campaign ORDER BY observed_at DESC LIMIT 100) x),'[]'::jsonb),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT * FROM public.seo_keyword_history WHERE _campaign IS NULL OR campaign_id=_campaign ORDER BY created_at DESC LIMIT 50) x),'[]'::jsonb),
 'counts',(SELECT jsonb_build_object('researched',count(*),'approved',count(*) FILTER(WHERE status='approved'),'highPriority',count(*) FILTER(WHERE priority IN ('P0','P1')),'unmapped',count(*) FILTER(WHERE status='approved' AND target_url=''),'awaitingReview',count(*) FILTER(WHERE status='in_review'),'opportunities',count(*) FILTER(WHERE opportunity<>'')) FROM public.seo_keywords WHERE _campaign IS NULL OR campaign_id=_campaign),
 'execution_enabled',(SELECT execution_enabled FROM public.seo_studio_settings LIMIT 1));
END $$;
REVOKE ALL ON FUNCTION public.seo_keyword_snapshot(uuid,text,text,integer,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.seo_keyword_snapshot(uuid,text,text,integer,text,text,text,text,text) TO authenticated;
