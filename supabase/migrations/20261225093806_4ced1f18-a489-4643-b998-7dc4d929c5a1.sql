-- yaarzo-lobby-presence-doorbell
CREATE FUNCTION public.chat_presence_doorbell() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.room_id IS NOT DISTINCT FROM NEW.room_id AND OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NULL; END IF;
 END IF;
 IF TG_OP IN ('UPDATE','DELETE') AND OLD.room_id IS NOT NULL THEN
  PERFORM realtime.send('{}'::jsonb,'presence','room:'||OLD.room_id::text,true);
 END IF;
 IF TG_OP IN ('INSERT','UPDATE') AND NEW.room_id IS NOT NULL THEN
  PERFORM realtime.send('{}'::jsonb,'presence','room:'||NEW.room_id::text,true);
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.chat_presence_doorbell() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_presence_doorbell AFTER INSERT OR UPDATE OR DELETE ON public.chat_user_presence FOR EACH ROW EXECUTE FUNCTION public.chat_presence_doorbell();