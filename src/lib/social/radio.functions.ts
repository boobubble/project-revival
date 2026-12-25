import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { radioStationSchema, radioWriteSchema } from "./radio";
export const listRadioStations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { data, error } = await context.supabase.rpc("yaarzo_radio_list");
    if (error) throw new Error("Radio stations could not be loaded. Please retry.");
    return z.array(radioStationSchema).parse(data);
  });
export const saveRadioStation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => radioWriteSchema.parse(input))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const result = await context.supabase.rpc("yaarzo_radio_save", { _payload: data });
    if (result.error) throw new Error("The station could not be saved. Reload before retrying.");
    return radioStationSchema.parse(result.data);
  });
