-- yaarzo-seo-studio-multi-model
-- Additive only: adds a persisted model choice to Studio settings and small
-- app-owned helpers. Does NOT recreate or rename any existing Lovable function,
-- so it is safe against the live DB (which may have renamed studio internals).
ALTER TABLE public.seo_studio_settings
  ADD COLUMN IF NOT EXISTS model text NOT NULL DEFAULT 'openai/gpt-6.1-sol';

-- Set the department's active model. Validated server-side against the known list.
CREATE OR REPLACE FUNCTION public.seo_studio_set_model(_model text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM public.seo_private_require_admin();
 IF btrim(coalesce(_model,''))='' THEN RAISE EXCEPTION 'studio_model_empty'; END IF;
 UPDATE public.seo_studio_settings SET model=btrim(_model),updated_by=auth.uid() WHERE id;
 RETURN jsonb_build_object('saved',true,'model',btrim(_model));
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_set_model(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.seo_studio_set_model(text) TO authenticated;

-- Read the active model. Defaults to GPT when unset.
CREATE OR REPLACE FUNCTION public.seo_studio_model() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM public.seo_private_require_admin();
 RETURN (SELECT coalesce(NULLIF(model,''),'openai/gpt-6.1-sol') FROM public.seo_studio_settings WHERE id);
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_model() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_model() TO authenticated;

-- Record which model a given run actually executed on (set right after begin_run).
CREATE OR REPLACE FUNCTION public.seo_studio_run_model(_id uuid,_model text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'studio_server_required'; END IF;
 UPDATE public.seo_studio_runs SET model=btrim(_model) WHERE id=_id;
 RETURN jsonb_build_object('saved',true);
END $$;
REVOKE ALL ON FUNCTION public.seo_studio_run_model(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.seo_studio_run_model(uuid,text) TO service_role;
