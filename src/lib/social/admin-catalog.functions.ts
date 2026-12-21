import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { catalogInputSchema, catalogWriteSchema, catalogRecordSchema } from "./admin-catalog";
import { isMissingContract } from "./contracts";
const rpcResult = z.object({ rows: z.array(catalogRecordSchema), hasMore: z.boolean() });
export const loadAdminCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => catalogInputSchema.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const client = context.supabase as unknown as {
      rpc: (
        name: string,
        args: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
    const result = await client.rpc("yaarzo_admin_catalog", {
      _section: data.section,
      _search: data.search,
      _page: data.page,
    });
    if (result.error) {
      if (!isMissingContract(result.error)) throw new Error("Catalog records could not be loaded.");
      return {
        ready: false,
        rows: [],
        hasMore: false,
        message:
          "This catalog requires the reviewed administrative service. No settings have been changed.",
      };
    }
    return { ready: true, ...rpcResult.parse(result.data), message: null };
  });
export const saveAdminCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => catalogWriteSchema.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const client = context.supabase as unknown as {
      rpc: (
        name: string,
        args: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
    const result = await client.rpc("yaarzo_save_admin_catalog", { _payload: data });
    if (result.error)
      return {
        ok: false as const,
        error: isMissingContract(result.error)
          ? "Saving requires the reviewed administrative catalog service."
          : "This record could not be saved. Reload it before retrying.",
      };
    return { ok: true as const, data: catalogRecordSchema.parse(result.data) };
  });
