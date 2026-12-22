-- Chat images are uploaded and opened only through the app server (service role),
-- which checks room/conversation membership first. Direct client access is not used.
DROP POLICY IF EXISTS "yaarzo_chat_attachment_read" ON storage.objects;
DROP POLICY IF EXISTS "yaarzo_chat_attachment_upload" ON storage.objects;