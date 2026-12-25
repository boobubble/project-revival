import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export type AdminRow = {
  id: string;
  name: string;
  status: string;
  detail: string;
  createdAt: string;
  roomId?: string | null;
  userId?: string | null;
};
export type AdminWorkspaceData = {
  ready: boolean;
  message: string | null;
  rows: AdminRow[];
  stats: Record<string, number>;
  hasMore: boolean;
};
export type AdminActionInput =
  | {
      action: "resolve-report";
      id: string;
      status: "open" | "reviewing" | "resolved" | "dismissed";
    }
  | { action: "add-member"; roomId: string; userId: string; role: "member" | "moderator" }
  | {
      action: "role";
      userId: string;
      role: "admin" | "moderator" | "user";
      operation: "grant" | "revoke";
      requestId: string;
    };
export const getAdminWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        section: z.string().max(60),
        search: z.string().max(100).default(""),
        page: z.number().int().min(0).max(10000).default(0),
        filter: z.string().max(40).default("all"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }): Promise<AdminWorkspaceData> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { readAdminWorkspace } = await import("./admin-read.server");
    return readAdminWorkspace(context.supabase, supabaseAdmin, data);
  });
export const adminAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("resolve-report"),
          id: z.string().uuid(),
          status: z.enum(["open", "reviewing", "resolved", "dismissed"]),
        }),
        z.object({
          action: z.literal("add-member"),
          roomId: z.string().uuid(),
          userId: z.string().uuid(),
          role: z.enum(["member", "moderator"]),
        }),
        z.object({
          action: z.literal("role"),
          userId: z.string().uuid(),
          role: z.enum(["admin", "moderator", "user"]),
          operation: z.enum(["grant", "revoke"]),
          requestId: z.string().uuid(),
        }),
      ])
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { requirePlatformAdmin } = await import("./social.server");
    await requirePlatformAdmin(context.supabase);
    setResponseHeader("Cache-Control", "private, no-store");
    if (data.action === "role") {
      const client = context.supabase as unknown as {
        rpc: (
          name: string,
          args: Record<string, unknown>,
        ) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
      };
      const result = await client.rpc("yaarzo_set_global_role", { _payload: data });
      if (result.error)
        return {
          ok: false,
          error:
            result.error.message.includes("last_admin_required")
              ? "The last administrator cannot be removed. Assign another administrator first."
              : "The role change could not be saved. Check your access and reload before retrying.",
        };
      z.object({ saved: z.literal(true) }).parse(result.data);
      return { ok: true };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.action === "resolve-report") {
      const r = await supabaseAdmin.rpc("chat_resolve_report", {
        _actor: context.userId,
        _report_id: data.id,
        _status: data.status,
      });
      if (r.error) return { ok: false, error: "The report could not be updated. Please retry." };
      return { ok: true };
    }
    if (data.action === "add-member") {
      const r = await supabaseAdmin.rpc("chat_add_room_member", {
        _actor: context.userId,
        _room_id: data.roomId,
        _user_id: data.userId,
        _role: data.role,
      });
      if (r.error)
        return {
          ok: false,
          error: "The member could not be added. Check the room and role permissions.",
        };
      return { ok: true };
    }
    // Role changes require a separate reviewed RPC, never direct client writes.
    return {
      ok: false,
      error:
        "Global role changes require the separately approved, audited role-management contract.",
    };
  });
