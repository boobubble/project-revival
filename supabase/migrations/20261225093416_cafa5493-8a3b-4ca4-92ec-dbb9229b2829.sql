-- yaarzo-lobby-lifecycle-service-policy
CREATE POLICY lobby_join_sessions_service ON chat_private.lobby_join_sessions FOR ALL TO service_role USING(true) WITH CHECK(true);