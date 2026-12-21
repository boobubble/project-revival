import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { gameTypes } from "./contracts";
export const getGameRecords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    z
      .object({
        game: z.enum(gameTypes).optional(),
        friends: z.boolean(),
        page: z.number().int().min(0).max(1000),
      })
      .parse(value),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { gameRecords } = await import("./games.server");
    return gameRecords(context.supabase, context.userId, data);
  });
