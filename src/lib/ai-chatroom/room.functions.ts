import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roomCommandSchema } from "./contracts";
export const getAiRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { loadRoomSnapshot } = await import("./room.server");
    return loadRoomSnapshot(context.supabase);
  });
export const changeAiRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => roomCommandSchema.parse(v))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { changeRoom } = await import("./room.server");
    return changeRoom(context.supabase, data);
  });
export const tickAiRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requireConfigurationAdmin } = await import("@/lib/system/configuration.server");
    await requireConfigurationAdmin(context.supabase);
    const { processRoomBatch } = await import("./room.server");
    return processRoomBatch();
  });
