CREATE TABLE public.system_latency_checks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), administrator_id uuid NOT NULL, command text NOT NULL, report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
REVOKE ALL ON public.system_latency_checks FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.system_latency_checks TO authenticated;
GRANT SELECT, INSERT ON public.system_latency_checks TO service_role;
ALTER TABLE public.system_latency_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY system_latency_admin_read ON public.system_latency_checks FOR SELECT TO authenticated USING ((SELECT public.system_is_config_admin()));
CREATE INDEX system_latency_checks_created_idx ON public.system_latency_checks(created_at DESC);
CREATE INDEX system_latency_checks_actor_idx ON public.system_latency_checks(administrator_id);
