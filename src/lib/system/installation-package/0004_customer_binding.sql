CREATE OR REPLACE FUNCTION public.system_commit_configuration(_actor uuid, _action text, _identifier text, _public jsonb, _secret jsonb DEFAULT NULL::jsonb, _expected integer DEFAULT 0, _status text DEFAULT 'pending'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _version integer; _current jsonb;
BEGIN
IF NOT EXISTS(SELECT 1 FROM public.system_config_admins a JOIN public.user_roles r ON r.user_id=a.user_id AND r.role='admin' WHERE a.user_id=_actor) THEN RAISE EXCEPTION 'Configuration administrator required'; END IF;
IF _action NOT IN ('save_integration','save_runtime','save_secret','install_step','install_lock','install_unlock','test') THEN RAISE EXCEPTION 'Invalid action'; END IF;
PERFORM pg_advisory_xact_lock(hashtext('yaarzo_config:'||_identifier));
IF _action='save_integration' THEN
IF _identifier='supabase' AND (_public->>'projectId') IS DISTINCT FROM (SELECT value->>'bindingProject' FROM public.system_runtime_settings WHERE key='installer') THEN RAISE EXCEPTION 'Protected live project cannot be replaced'; END IF;
SELECT version INTO _version FROM public.system_integrations WHERE identifier=_identifier FOR UPDATE;
IF coalesce(_version,0)<>_expected THEN RAISE EXCEPTION 'Configuration changed; reload and retry'; END IF;
INSERT INTO public.system_integrations(identifier,integration_type,display_name,enabled,public_configuration,connection_status,last_tested_at,version) VALUES(_identifier,_identifier,_identifier,coalesce((_public->>'enabled')::boolean,false),_public,_status,CASE WHEN _status='connected' THEN now() ELSE NULL END,_expected+1) ON CONFLICT(identifier) DO UPDATE SET enabled=EXCLUDED.enabled,public_configuration=EXCLUDED.public_configuration,connection_status=EXCLUDED.connection_status,last_tested_at=EXCLUDED.last_tested_at,version=EXCLUDED.version;
ELSIF _action IN ('save_runtime','install_step','install_lock','install_unlock') THEN
IF _identifier NOT IN ('application','installer') THEN RAISE EXCEPTION 'Invalid setting'; END IF;
SELECT value,version INTO _current,_version FROM public.system_runtime_settings WHERE key=_identifier FOR UPDATE;
IF coalesce(_version,0)<>_expected THEN RAISE EXCEPTION 'Configuration changed; reload and retry'; END IF;
IF _identifier='installer' AND coalesce((_current->>'locked')::boolean,false) AND _action<>'install_unlock' THEN RAISE EXCEPTION 'Installer locked'; END IF;
INSERT INTO public.system_runtime_settings(key,value,version) VALUES(_identifier,_public,_expected+1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,version=EXCLUDED.version;
END IF;
IF _identifier='installer' AND _action IN ('install_step','install_lock','install_unlock') THEN UPDATE public.system_runtime_settings SET value=value || jsonb_build_object('bindingProject',_current->>'bindingProject') WHERE key='installer'; END IF;
IF _secret IS NOT NULL THEN
INSERT INTO public.system_secret_store(name,ciphertext,iv,key_version,updated_by) VALUES(_secret->>'name',_secret->>'ciphertext',_secret->>'iv','v1',_actor) ON CONFLICT(name) DO UPDATE SET ciphertext=EXCLUDED.ciphertext,iv=EXCLUDED.iv,key_version='v1',updated_by=_actor;
END IF;
INSERT INTO public.system_configuration_audit(administrator_id,action,integration_identifier,changed_names,success) VALUES(_actor,_action,_identifier,ARRAY(SELECT jsonb_object_keys(coalesce(_public,'{}'))) || CASE WHEN _secret IS NULL THEN '{}'::text[] ELSE ARRAY[_secret->>'name'] END,CASE WHEN _action='test' THEN _status='connected' ELSE true END);
RETURN jsonb_build_object('ok',true,'version',_expected+1);
END $function$
;
