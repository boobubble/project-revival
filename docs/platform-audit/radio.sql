CREATE TABLE public.yaarzo_radio_stations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL CHECK(length(name) BETWEEN 2 AND 100),stream_url text NOT NULL,enabled boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.yaarzo_radio_stations TO authenticated;
GRANT ALL ON public.yaarzo_radio_stations TO service_role;
REVOKE ALL ON public.yaarzo_radio_stations FROM PUBLIC,anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.yaarzo_radio_stations FROM authenticated;
ALTER TABLE public.yaarzo_radio_stations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read enabled stations; admins manage catalog" ON public.yaarzo_radio_stations FOR SELECT TO authenticated USING(enabled OR public.current_user_has_role('admin'));
CREATE FUNCTION public.yaarzo_radio_list() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public,pg_temp AS $$SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'streamUrl',stream_url,'enabled',enabled,'version',version) ORDER BY name,id),'[]'::jsonb) FROM public.yaarzo_radio_stations WHERE auth.uid() IS NOT NULL$$;
REVOKE ALL ON FUNCTION public.yaarzo_radio_list() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_radio_list() TO authenticated;
CREATE FUNCTION yaarzo_admin_private.radio_save(_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r public.yaarzo_radio_stations; rid uuid:=nullif(_payload->>'id','')::uuid; url text:=_payload->>'streamUrl';
BEGIN
 IF NOT coalesce(public.current_user_has_role('admin'),false) THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN ('id','name','streamUrl','enabled','expectedVersion')) OR url IS NULL OR length(url)>1000 OR url !~ '^https://[A-Za-z0-9.-]+(:443)?/[A-Za-z0-9/_.,~%+@=-]*$' OR url ~ '^https://(localhost|127\.|0\.|10\.|192\.168\.)' OR _payload->>'name' IS NULL OR _payload->>'enabled' IS NULL THEN RAISE EXCEPTION 'invalid_station'; END IF;
 IF rid IS NULL THEN
  IF (_payload->>'expectedVersion')::integer IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'version_conflict'; END IF;
  INSERT INTO public.yaarzo_radio_stations(name,stream_url,enabled) VALUES(trim(_payload->>'name'),url,(_payload->>'enabled')::boolean) RETURNING * INTO r;
 ELSE
  UPDATE public.yaarzo_radio_stations SET name=trim(_payload->>'name'),stream_url=url,enabled=(_payload->>'enabled')::boolean,version=version+1,updated_at=now() WHERE id=rid AND version=(_payload->>'expectedVersion')::integer RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'version_conflict'; END IF;
 END IF;
 INSERT INTO public.social_audit(actor_id,action,target_id,details) VALUES(auth.uid(),'radio.station.save',r.id,jsonb_build_object('version',r.version,'enabled',r.enabled));
 RETURN jsonb_build_object('id',r.id,'name',r.name,'streamUrl',r.stream_url,'enabled',r.enabled,'version',r.version);
END $$;
REVOKE ALL ON FUNCTION yaarzo_admin_private.radio_save(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION yaarzo_admin_private.radio_save(jsonb) TO authenticated;
CREATE FUNCTION public.yaarzo_radio_save(_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$BEGIN IF NOT coalesce(public.current_user_has_role('admin'),false) THEN RAISE EXCEPTION 'forbidden'; END IF; RETURN yaarzo_admin_private.radio_save(_payload); END $$;
REVOKE ALL ON FUNCTION public.yaarzo_radio_save(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.yaarzo_radio_save(jsonb) TO authenticated;
