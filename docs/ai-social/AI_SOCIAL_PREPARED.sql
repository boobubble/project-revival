-- Prepared only. Apply to an isolated development database first; never auto-run on LIVE.
BEGIN;
-- One-shot installer: an existing private schema is never overwritten or silently upgraded.
DO $ai_social_install_guard$
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'ai_social_owner_required'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='ai_social_private') THEN RAISE EXCEPTION 'ai_social_already_installed'; END IF;
END $ai_social_install_guard$;
CREATE SCHEMA ai_social_private;
REVOKE ALL ON SCHEMA ai_social_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE ai_social_private.settings (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false, daily_budget bigint NOT NULL DEFAULT 0 CHECK(daily_budget>=0), monthly_budget bigint NOT NULL DEFAULT 0 CHECK(monthly_budget>=0), version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_social_private.configs (feature text PRIMARY KEY CHECK(feature IN('friends','dm','feed','poetry','seo')), enabled boolean NOT NULL DEFAULT false, provider text NOT NULL DEFAULT 'scalemax' CHECK(provider IN('openai','anthropic','scalemax')), model text NOT NULL DEFAULT 'gpt-6.1-terra', input_price bigint NOT NULL DEFAULT 0 CHECK(input_price>=0), output_price bigint NOT NULL DEFAULT 0 CHECK(output_price>=0), daily_budget bigint NOT NULL DEFAULT 0 CHECK(daily_budget>=0), monthly_budget bigint NOT NULL DEFAULT 0 CHECK(monthly_budget>=0), user_daily_limit integer NOT NULL DEFAULT 10 CHECK(user_daily_limit BETWEEN 1 AND 1000), max_tokens integer NOT NULL DEFAULT 500 CHECK(max_tokens BETWEEN 64 AND 1500), version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_social_private.personas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(name) BETWEEN 2 AND 40), bio text NOT NULL DEFAULT '' CHECK(length(bio)<=500), personality text NOT NULL CHECK(personality IN('Friendly','Funny','Romantic','Motivational','Intellectual','Poetry Lover','Helpful')), instructions text NOT NULL DEFAULT '' CHECK(length(instructions)<=1000), enabled boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_social_private.friend_links (actor uuid NOT NULL REFERENCES public.profiles(id), persona uuid NOT NULL REFERENCES ai_social_private.personas(id), conversation uuid NOT NULL REFERENCES public.chat_conversations(id), PRIMARY KEY(actor,persona), UNIQUE(conversation), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_social_private.consents (actor uuid NOT NULL REFERENCES public.profiles(id), conversation uuid NOT NULL REFERENCES public.chat_conversations(id), enabled boolean NOT NULL, automatic boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor,conversation));
CREATE TABLE ai_social_private.runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES public.profiles(id), request_id uuid NOT NULL, payload_hash text NOT NULL, feature text NOT NULL REFERENCES ai_social_private.configs(feature), provider text NOT NULL, model text NOT NULL, config_version integer NOT NULL, status text NOT NULL DEFAULT 'running' CHECK(status IN('running','completed','failed','unknown')), reserved bigint NOT NULL CHECK(reserved>=0), cost bigint NOT NULL CHECK(cost>=0), input_tokens bigint, output_tokens bigint, input_price bigint NOT NULL, output_price bigint NOT NULL, max_tokens integer NOT NULL, conversation uuid REFERENCES public.chat_conversations(id), source_id uuid REFERENCES public.chat_messages(id), persona uuid REFERENCES ai_social_private.personas(id), result jsonb, error_code text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(actor,request_id));
CREATE UNIQUE INDEX ai_social_source_once ON ai_social_private.runs(actor,source_id) WHERE source_id IS NOT NULL AND status IN('running','completed','unknown');
CREATE INDEX ai_social_runs_budget ON ai_social_private.runs(feature,created_at);
CREATE INDEX ai_social_runs_actor ON ai_social_private.runs(actor,created_at);
CREATE TABLE ai_social_private.drafts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES public.profiles(id), run uuid NOT NULL REFERENCES ai_social_private.runs(id), feature text NOT NULL, body text NOT NULL CHECK(length(body) BETWEEN 1 AND (5000-length('[AI-generated · reviewed]'||E'\n'))), fingerprint text NOT NULL, language text NOT NULL, category text NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','review','approved','published','rejected')), version integer NOT NULL DEFAULT 1, approved_version integer, published_entry uuid REFERENCES public.social_entries(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ai_social_drafts_actor ON ai_social_private.drafts(actor,created_at);
CREATE INDEX ai_social_drafts_fingerprint ON ai_social_private.drafts(fingerprint);
CREATE TABLE ai_social_private.schedules (id uuid PRIMARY KEY, actor uuid NOT NULL REFERENCES public.profiles(id), prompt text NOT NULL CHECK(length(prompt) BETWEEN 1 AND 1200), language text NOT NULL CHECK(language IN('Hindi','English','Hinglish','Urdu')), interval_hours integer NOT NULL CHECK(interval_hours BETWEEN 1 AND 720), enabled boolean NOT NULL DEFAULT false, next_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ai_social_schedules_due ON ai_social_private.schedules(next_at) WHERE enabled;
CREATE TABLE ai_social_private.audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL, action text NOT NULL, target text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ai_social_audit_actor ON ai_social_private.audit(actor,created_at);
REVOKE ALL ON ALL TABLES IN SCHEMA ai_social_private FROM PUBLIC,anon,authenticated,service_role;
-- Private tables are unreachable via the browser; force RLS as defense in depth.
DO $$ DECLARE t text; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='ai_social_private' LOOP EXECUTE format('ALTER TABLE ai_social_private.%I ENABLE ROW LEVEL SECURITY',t); END LOOP; END $$;
INSERT INTO ai_social_private.settings(singleton) VALUES(true);
INSERT INTO ai_social_private.configs(feature) SELECT unnest(ARRAY['friends','dm','feed','poetry','seo']);
CREATE FUNCTION ai_social_private.touch() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['settings','configs','personas','consents','runs','drafts','schedules'] LOOP EXECUTE format('CREATE TRIGGER ai_social_touch BEFORE UPDATE ON ai_social_private.%I FOR EACH ROW EXECUTE FUNCTION ai_social_private.touch()',t); END LOOP; END $$;
CREATE FUNCTION ai_social_private.audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'ai_audit_immutable'; RETURN NULL; END $$;
CREATE TRIGGER ai_social_audit_immutable BEFORE UPDATE OR DELETE ON ai_social_private.audit FOR EACH ROW EXECUTE FUNCTION ai_social_private.audit_immutable();
CREATE TRIGGER ai_social_audit_no_truncate BEFORE TRUNCATE ON ai_social_private.audit FOR EACH STATEMENT EXECUTE FUNCTION ai_social_private.audit_immutable();
CREATE FUNCTION ai_social_private.assert_identity(_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ BEGIN
 IF _actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_actor) THEN RAISE EXCEPTION 'ai_unauthorized'; END IF;
END $$;
CREATE FUNCTION ai_social_private.assert_actor(_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ BEGIN
 PERFORM ai_social_private.assert_identity(_actor);
 IF chat_private.is_restricted('ban',_actor,NULL,NULL) OR chat_private.is_restricted('mute',_actor,NULL,NULL) THEN RAISE EXCEPTION 'ai_restricted'; END IF;
END $$;
CREATE FUNCTION ai_social_private.is_admin(_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT coalesce(chat_private.has_role(_actor,'admin'),false) $$;
CREATE FUNCTION ai_social_private.config_dto(c ai_social_private.configs) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$ SELECT jsonb_build_object('feature',c.feature,'enabled',c.enabled,'provider',c.provider,'model',c.model,'inputPrice',c.input_price,'outputPrice',c.output_price,'dailyBudget',c.daily_budget,'monthlyBudget',c.monthly_budget,'userDailyLimit',c.user_daily_limit,'maxTokens',c.max_tokens,'version',c.version) $$;
CREATE FUNCTION ai_social_private.publish_draft(_draft ai_social_private.drafts) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE previous_sub text:=current_setting('request.jwt.claim.sub',true); previous_claims text:=current_setting('request.jwt.claims',true); result jsonb; BEGIN
 -- The approved draft owns the actor; never use the approving administrator as author.
 PERFORM set_config('request.jwt.claim.sub',_draft.actor::text,true);
 IF previous_claims IS NOT NULL AND previous_claims<>'' THEN
  PERFORM set_config('request.jwt.claims',jsonb_set(previous_claims::jsonb,'{sub}',to_jsonb(_draft.actor::text),true)::text,true);
 END IF;
 result:=public.social_execute('create',jsonb_build_object('action','create','kind',CASE WHEN _draft.feature='poetry' THEN 'poem' ELSE 'post' END,'body','[AI-generated · reviewed]'||E'\n'||_draft.body,'language',_draft.language,'category',_draft.category,'requestId',_draft.id));
 PERFORM set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
 IF previous_claims IS NOT NULL AND previous_claims<>'' THEN PERFORM set_config('request.jwt.claims',previous_claims,true); END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.ai_social_snapshot(_admin boolean DEFAULT false,_persona uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ DECLARE a uuid:=auth.uid(); v uuid; BEGIN
 PERFORM ai_social_private.assert_actor(a);
 IF _admin AND NOT ai_social_private.is_admin(a) THEN RAISE EXCEPTION 'ai_admin_required'; END IF;
 SELECT conversation INTO v FROM ai_social_private.friend_links WHERE actor=a AND persona=_persona;
 RETURN jsonb_build_object('ready',true,'admin',_admin,'master',(SELECT enabled FROM ai_social_private.settings),'version',(SELECT version FROM ai_social_private.settings),
 'globalDailyBudget',(SELECT daily_budget FROM ai_social_private.settings),'globalMonthlyBudget',(SELECT monthly_budget FROM ai_social_private.settings),
 'configs',coalesce((SELECT jsonb_agg(ai_social_private.config_dto(c) ORDER BY feature) FROM ai_social_private.configs c),'[]'),
 'profiles',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'bio',bio,'personality',personality,'instructions',CASE WHEN _admin THEN instructions ELSE '' END,'enabled',enabled,'version',version)) FROM ai_social_private.personas WHERE enabled OR _admin),'[]'),
 'drafts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'feature',feature,'body',body,'language',language,'category',category,'status',status,'version',version,'author',actor,'createdAt',created_at)) FROM (SELECT * FROM ai_social_private.drafts WHERE actor=a OR _admin ORDER BY created_at DESC LIMIT 50) d),'[]'),
 'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'body',body,'ai',sender_user_id IS NULL,'createdAt',created_at) ORDER BY seq) FROM (SELECT * FROM public.chat_messages WHERE conversation_id=v AND deleted_at IS NULL ORDER BY seq DESC LIMIT 20) m),'[]'),'conversationId',v,
 'consents',coalesce((SELECT jsonb_agg(jsonb_build_object('conversationId',c.conversation,'enabled',c.enabled,'automatic',c.automatic,'participantConsent',EXISTS(SELECT 1 FROM public.chat_conversation_members other WHERE other.conversation_id=c.conversation AND other.user_id<>a) AND NOT EXISTS(SELECT 1 FROM public.chat_conversation_members other LEFT JOIN ai_social_private.consents oc ON oc.conversation=other.conversation_id AND oc.actor=other.user_id WHERE other.conversation_id=c.conversation AND other.user_id<>a AND oc.enabled IS NOT TRUE))) FROM ai_social_private.consents c WHERE c.actor=a),'[]'),
 'usage',coalesce((SELECT jsonb_agg(jsonb_build_object('feature',feature,'requests',requests,'failures',failures,'inputTokens',it,'outputTokens',ot,'cost',cost)) FROM (SELECT feature,count(*) requests,count(*) FILTER(WHERE status IN('failed','unknown')) failures,coalesce(sum(input_tokens),0) it,coalesce(sum(output_tokens),0) ot,sum(cost) cost FROM ai_social_private.runs WHERE (actor=a OR _admin) AND created_at>=date_trunc('month',now()) GROUP BY feature) u),'[]'),
 'errors',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'feature',feature,'code',coalesce(error_code,status),'status',status,'createdAt',created_at)) FROM (SELECT * FROM ai_social_private.runs WHERE _admin AND status IN('failed','unknown') ORDER BY created_at DESC LIMIT 30) e),'[]'),
 'schedules',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'language',language,'intervalHours',interval_hours,'enabled',enabled,'nextAt',next_at,'version',version)) FROM ai_social_private.schedules WHERE _admin),'[]'));
END $$;
CREATE FUNCTION public.ai_social_command(_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE a uuid:=auth.uid(); op text:=_payload->>'action'; d jsonb; x ai_social_private.drafts; c uuid; new_body text; final_result jsonb; BEGIN
 IF op='consent' AND (_payload->>'enabled')::boolean IS NOT TRUE THEN
  PERFORM ai_social_private.assert_identity(a);
 ELSE
  PERFORM ai_social_private.assert_actor(a);
 END IF;
 IF op IN('master','config','schedule') AND public.system_is_config_admin() IS NOT TRUE THEN RAISE EXCEPTION 'ai_admin_required'; END IF;
 IF op='profile' AND NOT ai_social_private.is_admin(a) THEN RAISE EXCEPTION 'ai_admin_required'; END IF;
 IF op='master' THEN
  UPDATE ai_social_private.settings SET enabled=(_payload->>'enabled')::boolean,daily_budget=coalesce((_payload->>'dailyBudget')::bigint,daily_budget),monthly_budget=coalesce((_payload->>'monthlyBudget')::bigint,monthly_budget),version=version+1 WHERE version=(_payload->>'version')::integer;
  IF NOT FOUND THEN RAISE EXCEPTION 'ai_stale_version'; END IF;
 ELSIF op='config' THEN
  d:=_payload->'config';
  IF d->>'model' !~ '^[a-zA-Z0-9._:/\[\]-]{1,160}$' OR (d->>'dailyBudget')::bigint<0 OR (d->>'monthlyBudget')::bigint<0 THEN RAISE EXCEPTION 'ai_invalid_config'; END IF;
  IF (d->>'enabled')::boolean AND ((d->>'dailyBudget')::bigint=0 OR (d->>'monthlyBudget')::bigint=0 OR ((d->>'inputPrice')::bigint=0 AND (d->>'outputPrice')::bigint=0)) THEN RAISE EXCEPTION 'ai_budget_required'; END IF;
  UPDATE ai_social_private.configs SET enabled=(d->>'enabled')::boolean,provider=d->>'provider',model=d->>'model',input_price=(d->>'inputPrice')::bigint,output_price=(d->>'outputPrice')::bigint,daily_budget=(d->>'dailyBudget')::bigint,monthly_budget=(d->>'monthlyBudget')::bigint,user_daily_limit=(d->>'userDailyLimit')::integer,max_tokens=(d->>'maxTokens')::integer,version=version+1 WHERE feature=d->>'feature' AND version=(d->>'version')::integer;
  IF NOT FOUND THEN RAISE EXCEPTION 'ai_stale_version'; END IF;
 ELSIF op='profile' THEN
  d:=_payload->'profile';
  IF (d->>'version')::integer=0 THEN INSERT INTO ai_social_private.personas(id,name,bio,personality,instructions,enabled) VALUES((d->>'id')::uuid,btrim(d->>'name'),d->>'bio',d->>'personality',d->>'instructions',(d->>'enabled')::boolean);
  ELSE UPDATE ai_social_private.personas SET name=btrim(d->>'name'),bio=d->>'bio',personality=d->>'personality',instructions=d->>'instructions',enabled=(d->>'enabled')::boolean,version=version+1 WHERE id=(d->>'id')::uuid AND version=(d->>'version')::integer; IF NOT FOUND THEN RAISE EXCEPTION 'ai_stale_version'; END IF; END IF;
 ELSIF op='consent' THEN
  c:=(_payload->>'conversationId')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.chat_conversation_members WHERE conversation_id=c AND user_id=a) THEN RAISE EXCEPTION 'ai_forbidden'; END IF;
  IF (_payload->>'enabled')::boolean AND ((_payload->>'consent')::boolean IS NOT TRUE OR chat_private.dm_block_reason(c,a) IS NOT NULL) THEN RAISE EXCEPTION 'ai_consent_required'; END IF;
  INSERT INTO ai_social_private.consents(actor,conversation,enabled,automatic) VALUES(a,c,(_payload->>'enabled')::boolean,CASE WHEN (_payload->>'enabled')::boolean THEN (_payload->>'automatic')::boolean ELSE false END) ON CONFLICT(actor,conversation) DO UPDATE SET enabled=excluded.enabled,automatic=excluded.automatic;
 ELSIF op='draft' THEN
  SELECT * INTO x FROM ai_social_private.drafts WHERE id=(_payload->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR (x.actor<>a AND NOT ai_social_private.is_admin(a)) THEN RAISE EXCEPTION 'ai_forbidden'; END IF;
  IF x.version<>(_payload->>'version')::integer THEN RAISE EXCEPTION 'ai_stale_version'; END IF;
  IF x.status='published' THEN RAISE EXCEPTION 'ai_already_published'; END IF;
  new_body:=btrim(_payload->>'body'); IF length(new_body) NOT BETWEEN 1 AND (5000-length('[AI-generated · reviewed]'||E'\n')) THEN RAISE EXCEPTION 'ai_invalid_content'; END IF;
  IF _payload->>'operation'='edit' THEN UPDATE ai_social_private.drafts SET body=new_body,fingerprint=md5(lower(regexp_replace(new_body,'\s+',' ','g'))),status='draft',approved_version=NULL,version=version+1 WHERE id=x.id;
  ELSIF _payload->>'operation'='submit' AND x.status IN('draft','rejected') THEN UPDATE ai_social_private.drafts SET status='review' WHERE id=x.id;
  ELSIF _payload->>'operation' IN('approve','reject') THEN
   IF NOT ai_social_private.is_admin(a) OR x.status<>'review' THEN RAISE EXCEPTION 'ai_review_required'; END IF;
   UPDATE ai_social_private.drafts SET status=CASE WHEN _payload->>'operation'='approve' THEN 'approved' ELSE 'rejected' END,approved_version=CASE WHEN _payload->>'operation'='approve' THEN version ELSE NULL END WHERE id=x.id;
  ELSIF _payload->>'operation'='publish' THEN
   IF NOT ai_social_private.is_admin(a) OR x.status<>'approved' OR x.approved_version IS DISTINCT FROM x.version THEN RAISE EXCEPTION 'ai_exact_approval_required'; END IF;
   final_result:=ai_social_private.publish_draft(x);
   UPDATE ai_social_private.drafts SET status='published',published_entry=(final_result->>'id')::uuid WHERE id=x.id;
  ELSE RAISE EXCEPTION 'ai_invalid_transition'; END IF;
 ELSIF op='schedule' THEN
  IF (_payload->>'version')::integer=0 THEN INSERT INTO ai_social_private.schedules(id,actor,prompt,language,interval_hours,enabled) VALUES((_payload->>'id')::uuid,a,_payload->>'prompt',_payload->>'language',(_payload->>'intervalHours')::integer,(_payload->>'enabled')::boolean);
  ELSE UPDATE ai_social_private.schedules SET prompt=_payload->>'prompt',language=_payload->>'language',interval_hours=(_payload->>'intervalHours')::integer,enabled=(_payload->>'enabled')::boolean,version=version+1 WHERE id=(_payload->>'id')::uuid AND version=(_payload->>'version')::integer; IF NOT FOUND THEN RAISE EXCEPTION 'ai_stale_version'; END IF; END IF;
 ELSE RAISE EXCEPTION 'ai_invalid_action'; END IF;
 INSERT INTO ai_social_private.audit(actor,action,target) VALUES(a,op,coalesce(_payload->>'id',_payload->'config'->>'feature',_payload->'profile'->>'id','settings'));
 RETURN jsonb_build_object('saved',true);
END $$;
CREATE FUNCTION ai_social_private.begin_run(a uuid,p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE c ai_social_private.configs; r ai_social_private.runs; chosen ai_social_private.personas; v uuid; source uuid; history jsonb:='[]'; reservation bigint; BEGIN
 PERFORM ai_social_private.assert_actor(a);
 PERFORM pg_advisory_xact_lock(hashtextextended('ai_social_budget',0));
 IF (SELECT enabled FROM ai_social_private.settings) IS NOT TRUE THEN RAISE EXCEPTION 'ai_disabled'; END IF;
 SELECT * INTO c FROM ai_social_private.configs WHERE feature=p->>'feature';
 IF NOT FOUND OR NOT c.enabled  THEN RAISE EXCEPTION 'ai_disabled'; END IF;
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR jsonb_typeof(p->'prompt') IS DISTINCT FROM 'string' OR jsonb_typeof(p->'language') IS DISTINCT FROM 'string' OR jsonb_typeof(p->'tone') IS DISTINCT FROM 'string' OR jsonb_typeof(p->'category') IS DISTINCT FROM 'string' OR jsonb_typeof(p->'consent') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p->'variations') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'ai_invalid_input'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) k WHERE k NOT IN('feature','prompt','language','tone','category','variations','requestId','consent','profileId','conversationId','sourceId')) THEN RAISE EXCEPTION 'ai_invalid_input'; END IF;
 IF p->>'language' NOT IN('Hindi','English','Hinglish','Urdu') OR p->>'consent'<>'true' OR length(btrim(p->>'prompt')) NOT BETWEEN 1 AND 1200 OR length(p->>'tone') NOT BETWEEN 1 AND 60 OR length(p->>'category')>60 OR (p->>'variations')::integer NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'ai_invalid_input'; END IF;
 IF c.feature IN('feed','seo') AND NOT ai_social_private.is_admin(a) THEN RAISE EXCEPTION 'ai_admin_required'; END IF;
 SELECT * INTO r FROM ai_social_private.runs WHERE actor=a AND request_id=(p->>'requestId')::uuid;
 IF FOUND THEN
  IF r.payload_hash<>md5(p::text) THEN RAISE EXCEPTION 'ai_request_reused'; END IF;
  RETURN jsonb_build_object('existing',true,'id',r.id,'status',r.status,'result',r.result);
 END IF;
 PERFORM chat_private.hit_rate_limit('ai:'||a::text||':'||c.feature,'message');
 IF c.feature='friends' THEN
  SELECT * INTO chosen FROM ai_social_private.personas WHERE id=(p->>'profileId')::uuid AND enabled;
  IF NOT FOUND OR (p->>'variations')::integer<>1 THEN RAISE EXCEPTION 'ai_persona_unavailable'; END IF;
  PERFORM public.chat_assert_messaging_permission('user',a,true);
  IF chat_private.dm_privacy(a)='nobody' THEN RAISE EXCEPTION 'ai_forbidden'; END IF;
  SELECT conversation INTO v FROM ai_social_private.friend_links WHERE actor=a AND persona=chosen.id;
  IF v IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.chat_conversation_members WHERE conversation_id=v AND user_id=a) THEN RAISE EXCEPTION 'ai_forbidden'; END IF;
  IF v IS NULL THEN
   INSERT INTO public.chat_conversations(pair_key) VALUES('ai:'||a||':'||chosen.id) RETURNING id INTO v;
   INSERT INTO public.chat_conversation_members(conversation_id,user_id) VALUES(v,a);
   INSERT INTO ai_social_private.friend_links(actor,persona,conversation) VALUES(a,chosen.id,v);
  END IF;
 ELSIF c.feature='dm' THEN
  v:=(p->>'conversationId')::uuid; source:=(p->>'sourceId')::uuid;
  IF chat_private.dm_block_reason(v,a) IS NOT NULL OR NOT EXISTS(SELECT 1 FROM ai_social_private.consents WHERE actor=a AND conversation=v AND enabled) THEN RAISE EXCEPTION 'ai_consent_required'; END IF;
  IF EXISTS(SELECT 1 FROM public.chat_conversation_members cm LEFT JOIN ai_social_private.consents pc ON pc.conversation=cm.conversation_id AND pc.actor=cm.user_id WHERE cm.conversation_id=v AND cm.user_id<>a AND pc.enabled IS NOT TRUE) THEN RAISE EXCEPTION 'ai_participant_consent_required'; END IF;
  PERFORM public.chat_assert_messaging_permission('user',a,true);
  IF NOT EXISTS(SELECT 1 FROM public.chat_messages WHERE id=source AND conversation_id=v AND sender_user_id IS NOT NULL AND sender_user_id<>a AND kind='text' AND deleted_at IS NULL) THEN RAISE EXCEPTION 'ai_source_invalid'; END IF;
  IF EXISTS(SELECT 1 FROM public.chat_messages WHERE conversation_id=v AND seq>(SELECT seq FROM public.chat_messages WHERE id=source)) THEN RAISE EXCEPTION 'ai_source_stale'; END IF;
  IF EXISTS(SELECT 1 FROM ai_social_private.runs WHERE actor=a AND source_id=source AND status IN('running','completed','unknown')) THEN RAISE EXCEPTION 'ai_duplicate_reply'; END IF;
  IF (p->>'variations')::integer<>1 THEN RAISE EXCEPTION 'ai_invalid_input'; END IF;
 END IF;
 IF v IS NOT NULL THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('role',CASE WHEN sender_user_id=a THEN 'user' ELSE 'assistant' END,'content',left(body,1000)) ORDER BY seq),'[]') INTO history FROM (SELECT cm.* FROM public.chat_messages cm WHERE cm.conversation_id=v AND cm.deleted_at IS NULL AND (c.feature<>'dm' OR cm.sender_user_id IS NULL OR cm.sender_user_id=a OR EXISTS(SELECT 1 FROM ai_social_private.consents hc WHERE hc.conversation=cm.conversation_id AND hc.actor=cm.sender_user_id AND hc.enabled)) ORDER BY cm.seq DESC LIMIT 20) m;
 END IF;
 reservation:=ceil((150000::numeric*c.input_price+c.max_tokens::numeric*c.output_price)/1000000)::bigint;
 IF reservation<=0 OR c.daily_budget<=0 OR c.monthly_budget<=0 THEN RAISE EXCEPTION 'ai_budget_required'; END IF;
 IF (SELECT coalesce(sum(cost),0) FROM ai_social_private.runs WHERE feature=c.feature AND created_at>=date_trunc('day',now()))+reservation>c.daily_budget OR (SELECT coalesce(sum(cost),0) FROM ai_social_private.runs WHERE feature=c.feature AND created_at>=date_trunc('month',now()))+reservation>c.monthly_budget THEN RAISE EXCEPTION 'ai_budget_exceeded'; END IF;
 IF (SELECT coalesce(sum(cost),0) FROM ai_social_private.runs WHERE created_at>=date_trunc('day',now()))+reservation>(SELECT daily_budget FROM ai_social_private.settings) OR (SELECT coalesce(sum(cost),0) FROM ai_social_private.runs WHERE created_at>=date_trunc('month',now()))+reservation>(SELECT monthly_budget FROM ai_social_private.settings) THEN RAISE EXCEPTION 'ai_budget_exceeded'; END IF;
 IF (SELECT count(*) FROM ai_social_private.runs WHERE actor=a AND feature=c.feature AND created_at>=date_trunc('day',now()))>=c.user_daily_limit THEN RAISE EXCEPTION 'ai_user_quota'; END IF;
 INSERT INTO ai_social_private.runs(actor,request_id,payload_hash,feature,provider,model,config_version,reserved,cost,input_price,output_price,max_tokens,conversation,source_id,persona) VALUES(a,(p->>'requestId')::uuid,md5(p::text),c.feature,c.provider,c.model,c.version,reservation,reservation,c.input_price,c.output_price,c.max_tokens,v,source,chosen.id) RETURNING * INTO r;
 IF c.feature='friends' THEN INSERT INTO public.chat_messages(conversation_id,sender_user_id,sender_name,client_message_id,kind,body) SELECT v,a,display_name,(p->>'requestId')::uuid,'text',p->>'prompt' FROM public.profiles WHERE id=a; END IF;
 RETURN jsonb_build_object('existing',false,'id',r.id,'config',ai_social_private.config_dto(c),'history',history,'persona',coalesce(chosen.instructions,'')||' Personality: '||coalesce(chosen.personality,''),'conversationId',v);
END $$;
CREATE FUNCTION public.ai_social_begin(_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ SELECT ai_social_private.begin_run(auth.uid(),_payload) $$;
-- Service-only completion: browsers cannot submit model output or fabricated token usage.
CREATE FUNCTION public.ai_social_finish(_actor uuid,_id uuid,_output jsonb,_error text DEFAULT NULL,_ambiguous boolean DEFAULT true) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE r ai_social_private.runs; v text; content_hash text; draft_ids jsonb:='[]'; did uuid; c ai_social_private.configs; m public.chat_messages; final_result jsonb; BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ai_social_budget',0));
 SELECT * INTO r FROM ai_social_private.runs WHERE id=_id AND actor=_actor FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ai_forbidden'; END IF;
 IF r.status<>'running' THEN RETURN coalesce(r.result,jsonb_build_object('status',r.status)); END IF;
 IF _error IS NOT NULL THEN
  UPDATE ai_social_private.runs SET status=CASE WHEN _ambiguous THEN 'unknown' ELSE 'failed' END,error_code=left(_error,30),cost=CASE WHEN _ambiguous THEN cost ELSE 0 END,result=jsonb_build_object('status',CASE WHEN _ambiguous THEN 'unknown' ELSE 'failed' END,'retryable',NOT _ambiguous) WHERE id=r.id;
  RETURN jsonb_build_object('status',CASE WHEN _ambiguous THEN 'unknown' ELSE 'failed' END);
 END IF;
 IF jsonb_typeof(_output->'variations') IS DISTINCT FROM 'array' OR jsonb_array_length(_output->'variations') NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'ai_invalid_output'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_output->'variations') t WHERE jsonb_typeof(t)<>'string' OR length(t#>>'{}') NOT BETWEEN 1 AND 4500) THEN RAISE EXCEPTION 'ai_invalid_output'; END IF;
 -- Account every completed provider request even if current permission suppresses delivery.
 UPDATE ai_social_private.runs SET input_tokens=(_output->>'inputTokens')::bigint,output_tokens=(_output->>'outputTokens')::bigint,cost=CASE WHEN _output->>'inputTokens' IS NULL OR _output->>'outputTokens' IS NULL THEN reserved ELSE ceil(((_output->>'inputTokens')::numeric*input_price+(_output->>'outputTokens')::numeric*output_price)/1000000)::bigint END WHERE id=r.id;
 IF (SELECT enabled FROM ai_social_private.settings) IS NOT TRUE OR NOT EXISTS(SELECT 1 FROM ai_social_private.configs WHERE feature=r.feature AND enabled AND version=r.config_version) OR chat_private.is_restricted('ban',_actor,NULL,NULL) OR chat_private.is_restricted('mute',_actor,NULL,NULL) THEN
  UPDATE ai_social_private.runs SET status='completed',result=jsonb_build_object('status','suppressed') WHERE id=r.id; RETURN jsonb_build_object('status','suppressed'); END IF;
 IF r.feature IN('friends','dm') THEN
  BEGIN PERFORM public.chat_assert_messaging_permission('user',_actor,true); EXCEPTION WHEN OTHERS THEN UPDATE ai_social_private.runs SET status='completed',result=jsonb_build_object('status','suppressed') WHERE id=r.id; RETURN jsonb_build_object('status','suppressed'); END;
  IF r.feature='friends' AND (NOT EXISTS(SELECT 1 FROM public.chat_conversation_members WHERE conversation_id=r.conversation AND user_id=_actor) OR NOT EXISTS(SELECT 1 FROM ai_social_private.personas WHERE id=r.persona AND enabled) OR chat_private.dm_privacy(_actor)='nobody') THEN UPDATE ai_social_private.runs SET status='completed',result=jsonb_build_object('status','suppressed') WHERE id=r.id; RETURN jsonb_build_object('status','suppressed'); END IF;
  IF r.feature='dm' AND (chat_private.dm_block_reason(r.conversation,_actor) IS NOT NULL OR NOT EXISTS(SELECT 1 FROM ai_social_private.consents WHERE actor=_actor AND conversation=r.conversation AND enabled) OR EXISTS(SELECT 1 FROM public.chat_conversation_members cm LEFT JOIN ai_social_private.consents pc ON pc.conversation=cm.conversation_id AND pc.actor=cm.user_id WHERE cm.conversation_id=r.conversation AND cm.user_id<>_actor AND pc.enabled IS NOT TRUE) OR NOT EXISTS(SELECT 1 FROM public.chat_messages WHERE id=r.source_id AND deleted_at IS NULL) OR EXISTS(SELECT 1 FROM public.chat_messages WHERE conversation_id=r.conversation AND seq>(SELECT seq FROM public.chat_messages WHERE id=r.source_id))) THEN UPDATE ai_social_private.runs SET status='completed',result=jsonb_build_object('status','suppressed') WHERE id=r.id; RETURN jsonb_build_object('status','suppressed'); END IF;
  v:=_output->'variations'->>0;
  BEGIN
   IF r.feature='friends' THEN
    INSERT INTO public.chat_messages(conversation_id,sender_name,client_message_id,kind,body) SELECT r.conversation,left(p.name,35)||' · AI',r.id,'system','[AI friend]'||E'\n'||left(v,1900) FROM ai_social_private.personas p WHERE p.id=r.persona RETURNING * INTO m;
   ELSIF EXISTS(SELECT 1 FROM ai_social_private.consents WHERE actor=_actor AND conversation=r.conversation AND enabled AND automatic) THEN
    m:=public.chat_send_message(NULL,r.conversation,_actor,NULL,r.id,'[AI-assisted reply]'||E'\n'||left(v,1900),r.source_id,'[]');
   END IF;
  EXCEPTION WHEN OTHERS THEN
   UPDATE ai_social_private.runs SET status='failed',error_code='delivery_failed',result=jsonb_build_object('status','failed','sent',false,'retryable',true,'conversationId',r.conversation) WHERE id=r.id;
   RETURN jsonb_build_object('status','failed','sent',false,'retryable',true,'conversationId',r.conversation);
  END;
  IF m.id IS NOT NULL THEN UPDATE public.chat_conversations SET last_message_at=m.created_at WHERE id=r.conversation; END IF;
  final_result:=jsonb_build_object('status','completed','variations',_output->'variations','conversationId',r.conversation,'sent',m.id IS NOT NULL,'draftIds','[]'::jsonb);
 ELSIF r.feature='seo' THEN
  final_result:=jsonb_build_object('status','completed','sent',false,'draftIds','[]'::jsonb);
 ELSE
  FOR v IN SELECT jsonb_array_elements_text(_output->'variations') LOOP
   content_hash:=md5(lower(regexp_replace(btrim(v),'\s+',' ','g')));
   IF EXISTS(SELECT 1 FROM ai_social_private.drafts d WHERE d.fingerprint=content_hash) THEN CONTINUE; END IF;
   INSERT INTO ai_social_private.drafts(actor,run,feature,body,fingerprint,language,category) VALUES(_actor,r.id,r.feature,v,content_hash,_output->>'language',_output->>'category') RETURNING id INTO did;
   draft_ids:=draft_ids||jsonb_build_array(did);
  END LOOP;
  final_result:=jsonb_build_object('status','completed','variations',_output->'variations','draftIds',draft_ids,'sent',false,'conversationId',NULL);
 END IF;
 UPDATE ai_social_private.runs SET status='completed',result=final_result WHERE id=r.id;
 RETURN final_result;
END $$;
CREATE FUNCTION public.ai_social_due() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$ DECLARE a uuid:=auth.uid(); final_result jsonb; BEGIN
 PERFORM ai_social_private.assert_actor(a); IF NOT ai_social_private.is_admin(a) THEN RAISE EXCEPTION 'ai_admin_required'; END IF;
 IF (SELECT enabled FROM ai_social_private.settings) IS NOT TRUE THEN RAISE EXCEPTION 'ai_disabled'; END IF;
 WITH due AS (SELECT id FROM ai_social_private.schedules WHERE enabled AND next_at<=now() ORDER BY next_at LIMIT 1 FOR UPDATE SKIP LOCKED), claimed AS (UPDATE ai_social_private.schedules s SET next_at=now()+s.interval_hours*interval '1 hour' FROM due WHERE s.id=due.id RETURNING s.*)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'prompt',prompt,'language',language)),'[]') INTO final_result FROM claimed;
 RETURN final_result;
END $$;
CREATE FUNCTION public.ai_social_scheduled_begin() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s ai_social_private.schedules; p jsonb; b jsonb; BEGIN
 IF (SELECT enabled FROM ai_social_private.settings) IS NOT TRUE THEN RETURN NULL; END IF;
 SELECT * INTO s FROM ai_social_private.schedules WHERE enabled AND next_at<=now() ORDER BY next_at LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF NOT ai_social_private.is_admin(s.actor) THEN UPDATE ai_social_private.schedules SET enabled=false WHERE id=s.id; RETURN NULL; END IF;
 p:=jsonb_build_object('feature','feed','prompt',s.prompt,'language',s.language,'tone','Community','category','Scheduled draft','variations',1,'requestId',gen_random_uuid(),'consent',true,'profileId',NULL,'conversationId',NULL,'sourceId',NULL);
 b:=ai_social_private.begin_run(s.actor,p);
 UPDATE ai_social_private.schedules SET next_at=now()+interval_hours*interval '1 hour' WHERE id=s.id;
 RETURN jsonb_build_object('actor',s.actor,'input',p,'begin',b);
END $$;
REVOKE ALL ON FUNCTION public.ai_social_scheduled_begin() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_social_scheduled_begin() TO service_role;
DO $$ DECLARE f record; BEGIN FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='ai_social_private' OR (n.nspname='public' AND p.proname LIKE 'ai_social_%') LOOP EXECUTE format('ALTER FUNCTION %s OWNER TO postgres',f.signature); END LOOP; END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ai_social_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.ai_social_snapshot(boolean,uuid),public.ai_social_command(jsonb),public.ai_social_begin(jsonb),public.ai_social_due() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ai_social_snapshot(boolean,uuid),public.ai_social_command(jsonb),public.ai_social_begin(jsonb),public.ai_social_due() TO authenticated;
REVOKE ALL ON FUNCTION public.ai_social_finish(uuid,uuid,jsonb,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_social_finish(uuid,uuid,jsonb,text,boolean) TO service_role;
COMMIT;
