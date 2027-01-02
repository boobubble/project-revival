-- READ ONLY: run on the owner-approved isolated target, never production.
SELECT current_database(),current_user,inet_server_addr(),version();
SELECT to_regnamespace('ai_room_private') AS existing_ai_schema;
SELECT rolname FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','service_role');
WITH expected(schema_name,function_name) AS (VALUES
 ('auth','uid'),('public','system_is_config_admin'),('public','chat_join_room'),
 ('public','chat_heartbeat'),('public','chat_send_message'),('public','chat_assert_messaging_permission'),
 ('chat_private','can_read_room'),('chat_private','is_restricted'),('realtime','send'))
SELECT e.*,p.oid IS NOT NULL AS present,pg_get_function_identity_arguments(p.oid) AS arguments,
 pg_get_function_result(p.oid) AS result,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig
FROM expected e LEFT JOIN pg_namespace n ON n.nspname=e.schema_name
LEFT JOIN pg_proc p ON p.pronamespace=n.oid AND p.proname=e.function_name ORDER BY 1,2;
WITH required(table_schema,table_name,column_name) AS (VALUES
 ('public','profiles','id'),('public','profiles','display_name'),('public','profiles','bio'),('public','profiles','gender'),('public','profiles','avatar_url'),
 ('public','user_roles','user_id'),('public','user_roles','role'),
 ('public','chat_rooms','id'),('public','chat_rooms','name'),('public','chat_rooms','visibility'),('public','chat_rooms','archived_at'),('public','chat_rooms','sort_order'),
 ('public','chat_room_members','room_id'),('public','chat_room_members','user_id'),
 ('public','chat_messages','id'),('public','chat_messages','room_id'),('public','chat_messages','conversation_id'),('public','chat_messages','sender_user_id'),('public','chat_messages','sender_guest_id'),('public','chat_messages','body'),('public','chat_messages','kind'),('public','chat_messages','deleted_at'),('public','chat_messages','created_at'),('public','chat_messages','seq'),('public','chat_messages','client_message_id'),
 ('public','chat_user_presence','presence_key'),('public','chat_user_presence','user_id'),('public','chat_user_presence','room_id'),('public','chat_user_presence','status'),('public','chat_user_presence','last_seen_at'),
 ('auth','users','id'),('auth','users','raw_app_meta_data'),('auth','users','banned_until'))
SELECT r.*,c.column_name IS NOT NULL AS present,c.data_type,c.udt_name
FROM required r LEFT JOIN information_schema.columns c USING(table_schema,table_name,column_name) ORDER BY 1,2,3;
SELECT n.nspname,p.proname,pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE (n.nspname='public' AND p.proname IN ('chat_join_room','chat_heartbeat','chat_send_message','chat_assert_messaging_permission','system_is_config_admin'))
 OR (n.nspname='chat_private' AND p.proname IN ('can_read_room','is_restricted'));
-- Owner must review these real definitions and their transitive calls against the existing baseline.
