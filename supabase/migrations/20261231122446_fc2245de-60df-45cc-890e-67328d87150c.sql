CREATE INDEX ai_social_consents_conversation_idx ON ai_social_private.consents(conversation);
CREATE INDEX ai_social_drafts_published_entry_idx ON ai_social_private.drafts(published_entry);
CREATE INDEX ai_social_drafts_run_idx ON ai_social_private.drafts(run);
CREATE INDEX ai_social_friend_links_persona_idx ON ai_social_private.friend_links(persona);
CREATE INDEX ai_social_runs_conversation_idx ON ai_social_private.runs(conversation);
CREATE INDEX ai_social_runs_persona_idx ON ai_social_private.runs(persona);
CREATE INDEX ai_social_runs_source_idx ON ai_social_private.runs(source_id);
CREATE INDEX ai_social_friend_links_conversation_idx ON ai_social_private.friend_links(conversation);
DO $ai_social_live_verification$
DECLARE t record; f record; role_name text;
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'ai_social_owner_required'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ai_social_private' AND c.relkind='r')<>9 THEN RAISE EXCEPTION 'ai_social_table_count'; END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'ai_social_%')<>6 THEN RAISE EXCEPTION 'ai_social_function_count'; END IF;
 IF (SELECT count(*) FROM ai_social_private.settings)<>1 OR EXISTS(SELECT 1 FROM ai_social_private.settings WHERE enabled OR daily_budget<>0 OR monthly_budget<>0) OR (SELECT count(*) FROM ai_social_private.configs)<>5 OR EXISTS(SELECT 1 FROM ai_social_private.configs WHERE enabled) OR EXISTS(SELECT 1 FROM ai_social_private.schedules WHERE enabled) THEN RAISE EXCEPTION 'ai_social_disabled_defaults'; END IF;
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_schema_privilege(role_name,'ai_social_private','USAGE') THEN RAISE EXCEPTION 'ai_social_private_schema_access'; END IF;
  FOR t IN SELECT c.oid,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ai_social_private' AND c.relkind='r' LOOP
   IF NOT t.relrowsecurity OR has_table_privilege(role_name,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'ai_social_private_table_access'; END IF;
  END LOOP;
  FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='ai_social_private' LOOP
   IF has_function_privilege(role_name,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'ai_social_private_helper_access'; END IF;
  END LOOP;
 END LOOP;
 BEGIN
  TRUNCATE ai_social_private.audit;
  RAISE EXCEPTION 'ai_social_audit_guard_missing';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'ai_audit_immutable' THEN RAISE; END IF;
 END;
 IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'ai_social_verification_requires_no_identity'; END IF;
 BEGIN
  PERFORM public.ai_social_snapshot(false,NULL);
  RAISE EXCEPTION 'ai_social_identity_guard_missing';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'ai_unauthorized' THEN RAISE; END IF;
 END;
 IF public.ai_social_scheduled_begin() IS NOT NULL THEN RAISE EXCEPTION 'ai_social_scheduler_not_inert'; END IF;
END $ai_social_live_verification$;