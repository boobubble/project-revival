-- READ ONLY; owner session on the isolated target after separately approved installation.
SELECT c.relname,pg_get_userbyid(c.relowner) AS owner,c.relrowsecurity,
 (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ai_room_private' AND c.relkind='r';
SELECT r.rolname,c.relname,has_schema_privilege(r.oid,n.oid,'USAGE') AS schema_usage,
 has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') AS any_direct_table_access
FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE r.rolname IN ('anon','authenticated','service_role') AND n.nspname='ai_room_private' AND c.relkind='r';
SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) AS arguments,
 pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_exec,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_exec,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_exec
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='ai_room_private' OR (n.nspname='public' AND p.proname LIKE 'ai_room_%') ORDER BY 1,2;
SELECT tgname,tgenabled,pg_get_triggerdef(oid) FROM pg_trigger WHERE tgname IN ('ai_room_enqueue','ai_room_welcome','ai_room_audit_rows','ai_room_audit_truncate');
SELECT data->>'enabled' AS enabled,data->>'maxOnline' AS cap,verified_model FROM ai_room_private.settings;
SELECT data->>'gender' AS gender,count(*) AS profiles,count(member_id) AS bound_members FROM ai_room_private.profiles GROUP BY 1;
SELECT count(*) AS enabled_rooms FROM ai_room_private.rooms WHERE enabled;
SELECT count(*) AS online_members FROM ai_room_private.profiles WHERE online_until>now();
SELECT status,count(*) FROM ai_room_private.events GROUP BY status;
-- Performance: separate providers/models; no mixing synthetic, failed or cancelled runs.
SELECT config->>'provider' AS provider,config->>'model' AS model,count(*) AS sample_count,
 percentile_cont(.5) WITHIN GROUP(ORDER BY queue_delay_ms) AS queue_p50_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY queue_delay_ms) AS queue_p95_ms,
 percentile_cont(.5) WITHIN GROUP(ORDER BY provider_generation_ms) AS generation_p50_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY provider_generation_ms) AS generation_p95_ms,
 percentile_cont(.5) WITHIN GROUP(ORDER BY delivery_ms) AS delivery_p50_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY delivery_ms) AS delivery_p95_ms,
 percentile_cont(.5) WITHIN GROUP(ORDER BY latency) AS end_to_end_p50_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY latency) AS end_to_end_p95_ms,
 sum(input_tokens) AS input_tokens,sum(output_tokens) AS output_tokens,sum(cost) AS calculated_micro_usd
FROM ai_room_private.runs WHERE status='completed' GROUP BY 1,2;
SELECT id,status,error,queue_delay_ms,provider_generation_ms,first_token_ms,delivery_ms,latency,
 input_tokens,output_tokens,cost,reserved,message_id,created_at,completed_at FROM ai_room_private.runs ORDER BY created_at;
