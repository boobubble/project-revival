-- DESTRUCTIVE ROLLBACK of 20261221_delivery_presence.sql. PREPARED ONLY.
-- Run only with separate authorization, on the target the migration was applied to.
--
-- WARNING: dropping the new tables PERMANENTLY DELETES every stored device receipt
-- and every presence lease. They cannot be recovered afterwards except from the export
-- described below or from a database backup.
--
-- Removes exactly these objects, all created by the migration, and nothing else:
--   functions  public.chat_gateway_dependencies()
--              public.chat_list_device_presence(uuid,uuid)
--              public.chat_device_lease(uuid,uuid,text,boolean)
--              public.chat_delivery_state(uuid,uuid,uuid[])
--              public.chat_device_received(uuid[],uuid)
--              public.chat_device_enabled()
--              public.chat_device_touch()
--   tables     public.chat_device_presence   (with its 2 indexes, primary key, trigger chat_presence_touch)
--              public.chat_device_receipts   (with its index, primary key, trigger chat_receipts_touch)
--              public.chat_device_settings   (with its primary key, trigger chat_settings_touch)
-- It never deletes or alters chat_messages, profiles, chat_rooms, chat_read_pointers,
-- chat_user_blocks, any other existing object, policy, grant or row. Tables are dropped
-- without CASCADE, so the script fails instead of removing anything that depends on them.
--
-- BEFORE RUNNING, in this order:
--   1. Stop the new gateway and keep the application's gateway chat switch OFF.
--   2. Turn the database switch OFF (as the database owner):
--        UPDATE public.chat_device_settings SET enabled=false WHERE id;
--   3. Export the receipts and check the row count of the file against the table:
--        psql:        \copy (SELECT message_id,user_id,device_id,received_at,created_at,updated_at FROM public.chat_device_receipts ORDER BY created_at,message_id,user_id,device_id) TO 'chat_device_receipts-export.csv' WITH (FORMAT csv, HEADER true)
--                     SELECT count(*) FROM public.chat_device_receipts;
--        SQL editor:  run the same SELECT and download the result as CSV.
--      Store the file privately: it links members to messages. Leases expire after 90 seconds
--      and carry no history; exporting public.chat_device_presence is optional.
--   4. Confirm the export in the SAME session, immediately before this script:
--        SET chat_device.rollback_confirmed = 'receipts-exported';
--
-- The whole script is one transaction: any failure leaves every object and row in place.
BEGIN;
DO $$
DECLARE switch_on boolean;
BEGIN
 IF coalesce(current_setting('chat_device.rollback_confirmed', true),'') <> 'receipts-exported' THEN
  RAISE EXCEPTION 'Rollback refused: export the receipts first, then SET chat_device.rollback_confirmed = ''receipts-exported'' in this session.';
 END IF;
 IF to_regclass('public.chat_device_settings') IS NOT NULL THEN
  EXECUTE 'SELECT coalesce((SELECT enabled FROM public.chat_device_settings WHERE id),false)' INTO switch_on;
  IF switch_on THEN
   RAISE EXCEPTION 'Rollback refused: the activation switch is ON. Stop the gateway and set chat_device_settings.enabled to false first.';
  END IF;
 END IF;
END $$;
DROP FUNCTION IF EXISTS public.chat_gateway_dependencies();
DROP FUNCTION IF EXISTS public.chat_list_device_presence(uuid,uuid);
DROP FUNCTION IF EXISTS public.chat_device_lease(uuid,uuid,text,boolean);
DROP FUNCTION IF EXISTS public.chat_delivery_state(uuid,uuid,uuid[]);
DROP FUNCTION IF EXISTS public.chat_device_received(uuid[],uuid);
DROP FUNCTION IF EXISTS public.chat_device_enabled();
DROP TABLE IF EXISTS public.chat_device_presence;
DROP TABLE IF EXISTS public.chat_device_receipts;
DROP TABLE IF EXISTS public.chat_device_settings;
DROP FUNCTION IF EXISTS public.chat_device_touch();
DO $$
BEGIN
 IF to_regclass('public.chat_messages') IS NULL OR to_regclass('public.profiles') IS NULL OR to_regclass('public.chat_rooms') IS NULL THEN
  RAISE EXCEPTION 'Rollback aborted: an original chat table is missing.';
 END IF;
END $$;
RESET chat_device.rollback_confirmed;
COMMIT;
