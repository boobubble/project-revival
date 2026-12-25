-- yaarzo-disable-self-message-deletion
CREATE OR REPLACE FUNCTION public.chat_delete_message(_user_id uuid, _guest_id uuid, _message_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'message_deletion_disabled' USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION public.chat_delete_message(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_delete_message(uuid,uuid,uuid) TO service_role;
REVOKE DELETE, UPDATE ON public.chat_messages FROM PUBLIC, anon, authenticated;