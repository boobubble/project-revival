-- Prepared only: separate authorization required. Non-destructive feature rollback.
-- Keeps skill history, original checksums, run inputs/outputs and existing Studio/CMS intact.
BEGIN;
SELECT pg_advisory_xact_lock(918273,1);
DO $guard$
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'skill_installer_owner_required'; END IF;
 IF coalesce(current_setting('seo_skill.rollback_confirmed',true),'') <> 'history-exported'
 THEN RAISE EXCEPTION 'skill_rollback_export_confirmation_required'; END IF;
 IF EXISTS(SELECT 1 FROM public.seo_studio_runs WHERE status IN ('running','unknown') AND inputs ? 'skills')
 THEN RAISE EXCEPTION 'skill_rollback_active_runs'; END IF;
END $guard$;
-- No CASCADE: unexpected dependencies abort the transaction.
DROP FUNCTION IF EXISTS public.seo_studio_skill_snapshot(integer) RESTRICT;
DROP FUNCTION IF EXISTS public.seo_studio_skill_save(jsonb) RESTRICT;
DROP FUNCTION IF EXISTS public.seo_studio_begin_skill_run(jsonb) RESTRICT;
REVOKE ALL ON SCHEMA seo_skill_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA seo_skill_private FROM PUBLIC,anon,authenticated,service_role;
-- Keep the table, RLS, immutable trigger and helpers for history and safe reinstatement.
COMMIT;