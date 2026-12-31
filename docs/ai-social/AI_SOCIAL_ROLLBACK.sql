-- Prepared only. Requires separate authorization; never auto-run on LIVE.
-- Non-destructive rollback: disable AI, remove public entry points, preserve private history.
-- Reinstalling requires a new reviewed installer; AI_SOCIAL_PREPARED.sql is intentionally one-shot.
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('ai_social_rollback',0));
DO $ai_social_rollback_guard$
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'ai_social_owner_required'; END IF;
 IF coalesce(current_setting('ai_social.rollback_confirmed',true),'') <> 'disable-and-preserve' THEN
  RAISE EXCEPTION 'ai_social_rollback_confirmation_required';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname='ai_social_private') THEN
  RAISE EXCEPTION 'ai_social_not_installed';
 END IF;
 IF EXISTS(SELECT 1 FROM ai_social_private.runs WHERE status='running') THEN
  RAISE EXCEPTION 'ai_social_rollback_active_runs';
 END IF;
END $ai_social_rollback_guard$;
UPDATE ai_social_private.settings SET enabled=false,version=version+1;
UPDATE ai_social_private.configs SET enabled=false,version=version+1;
UPDATE ai_social_private.schedules SET enabled=false,version=version+1;
REVOKE ALL ON FUNCTION public.ai_social_snapshot(boolean,uuid),public.ai_social_command(jsonb),public.ai_social_begin(jsonb),public.ai_social_due(),public.ai_social_finish(uuid,uuid,jsonb,text,boolean),public.ai_social_scheduled_begin() FROM PUBLIC,anon,authenticated,service_role;
DROP FUNCTION IF EXISTS public.ai_social_snapshot(boolean,uuid) RESTRICT;
DROP FUNCTION IF EXISTS public.ai_social_command(jsonb) RESTRICT;
DROP FUNCTION IF EXISTS public.ai_social_begin(jsonb) RESTRICT;
DROP FUNCTION IF EXISTS public.ai_social_due() RESTRICT;
DROP FUNCTION IF EXISTS public.ai_social_finish(uuid,uuid,jsonb,text,boolean) RESTRICT;
DROP FUNCTION IF EXISTS public.ai_social_scheduled_begin() RESTRICT;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ai_social_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA ai_social_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA ai_social_private FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
