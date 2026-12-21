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
    const result: AdminWorkspaceData = {
      ready: true,
      message: null,
      rows: [],
      stats: {},
      hasMore: false,
    };
    const start = data.page * 30;
    const end = start + 29;
    const check = (error: { message: string } | null) => {
      if (error) throw new Error("Administrative data could not be loaded. Please retry.");
    };
    if (
      data.section === "dashboard" ||
      data.section === "system" ||
      data.section === "live-activity"
    ) {
      const [profiles, rooms, messages, reports, actions, presence] = await Promise.all([
        supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
        supabaseAdmin
          .from("chat_rooms")
          .select("id", { count: "exact", head: true })
          .is("archived_at", null),
        supabaseAdmin
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .not("room_id", "is", null)
          .is("deleted_at", null),
        supabaseAdmin
          .from("chat_reports")
          .select("id", { count: "exact", head: true })
          .eq("status", "open"),
        supabaseAdmin.from("chat_moderation_actions").select("id", { count: "exact", head: true }),
        supabaseAdmin
          .from("chat_user_presence")
          .select("presence_key", { count: "exact", head: true })
          .gt("last_seen_at", new Date(Date.now() - 60000).toISOString()),
      ]);
      for (const row of [profiles, rooms, messages, reports, actions, presence]) check(row.error);
      result.stats = {
        users: profiles.count ?? 0,
        rooms: rooms.count ?? 0,
        room_messages: messages.count ?? 0,
        open_reports: reports.count ?? 0,
        moderation_actions: actions.count ?? 0,
        active_users: presence.count ?? 0,
      };
    } else if (["users", "profiles"].includes(data.section)) {
      let q = supabaseAdmin
        .from("profiles")
        .select("id,display_name,username,bio,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, end);
      if (data.search) q = q.ilike("display_name", `%${data.search.replace(/[%_\\]/g, "")}%`);
      const r = await q;
      check(r.error);
      result.rows = (r.data ?? []).map((p) => ({
        id: p.id,
        name: p.display_name,
        status: p.username ?? "No username",
        detail: p.bio ?? "",
        createdAt: p.created_at,
        userId: p.id,
      }));
    } else if (["chatrooms", "room-moderators"].includes(data.section)) {
      const r = await supabaseAdmin
        .from("chat_rooms")
        .select("id,name,visibility,description,created_at")
        .is("archived_at", null)
        .ilike("name", `%${data.search.replace(/[%_\\]/g, "")}%`)
        .order("sort_order")
        .order("id")
        .range(start, end);
      check(r.error);
      result.rows = (r.data ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        status: p.visibility,
        detail: p.description ?? "",
        createdAt: p.created_at,
        roomId: p.id,
      }));
    } else if (data.section === "staff") {
      const r = await supabaseAdmin
        .from("user_roles")
        .select("id,user_id,role,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, end);
      check(r.error);
      result.rows = (r.data ?? []).map((p) => ({
        id: p.id,
        name: p.user_id,
        status: p.role,
        detail: "Global platform role",
        createdAt: p.created_at,
        userId: p.user_id,
      }));
    } else if (["reports", "moderation"].includes(data.section)) {
      let q = supabaseAdmin
        .from("chat_reports")
        .select("id,reason,status,created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, end);
      if (["open", "reviewing", "resolved", "dismissed"].includes(data.filter))
        q = q.eq("status", data.filter as "open" | "reviewing" | "resolved" | "dismissed");
      const r = await q;
      check(r.error);
      result.rows = (r.data ?? []).map((p) => ({
        id: p.id,
        name: "Chat report",
        status: p.status,
        detail: p.reason,
        createdAt: p.created_at,
      }));
    } else if (data.section === "activity-logs") {
      const r = await supabaseAdmin
        .from("chat_moderation_actions")
        .select("id,action,reason,created_at,actor_user_id,room_id")
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, end);
      check(r.error);
      result.rows = (r.data ?? []).map((p) => ({
        id: p.id,
        name: p.action,
        status: p.room_id ? "Room moderation" : "Staff moderation",
        detail: `${p.reason ?? "No reason"} · Actor ${p.actor_user_id ?? "unknown"}`,
        createdAt: p.created_at,
      }));
    } else {
      result.ready = false;
      result.message =
        "This administrative service is unavailable. No records or settings have been changed.";
    }
    result.hasMore = result.rows.length === 30;
    return result;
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
            "Global role changes require the reviewed, audited role-management service and sufficient permissions.",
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
