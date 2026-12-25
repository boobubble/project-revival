import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import type { AdminWorkspaceData } from "./admin.functions";
const rowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  status: z.string(),
  detail: z.string(),
  createdAt: z.string(),
});
const pageSchema = z.object({ rows: z.array(rowSchema), hasMore: z.boolean() });
const safeSearch = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/[(),.]/g, " ")
    .trim();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Client = SupabaseClient<Database>;
export async function readAdminWorkspace(
  caller: Client,
  admin: Client,
  input: { section: string; search: string; page: number; filter: string },
): Promise<AdminWorkspaceData> {
  const result: AdminWorkspaceData = {
    ready: true,
    message: null,
    rows: [],
    stats: {},
    hasMore: false,
  };
  const check = (error: unknown) => {
    if (error) throw new Error("Administrative data could not be loaded. Please retry.");
  };
  const start = input.page * 30,
    end = start + 30,
    search = safeSearch(input.search);
  if (["dashboard", "system", "live-activity", "security"].includes(input.section)) {
    const response = await caller.rpc(
      input.section === "security" ? "yaarzo_admin_security" : "yaarzo_admin_overview",
    );
    check(response.error);
    result.stats = z.record(z.string(), z.number().int().nonnegative()).parse(response.data);
    return result;
  }
  if (input.section === "activity-logs") {
    const response = await caller.rpc("yaarzo_admin_activity", {
      _search: input.search,
      _page: input.page,
    });
    check(response.error);
    const page = pageSchema.parse(response.data);
    return { ...result, ...page };
  }
  if (["users", "profiles"].includes(input.section)) {
    let query = admin
      .from("profiles")
      .select("id,display_name,username,bio,created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, end);
    if (uuid.test(input.search.trim())) query = query.eq("id", input.search.trim());
    else if (search) query = query.or(`display_name.ilike.%${search}%,username.ilike.%${search}%`);
    const response = await query;
    check(response.error);
    result.rows = (response.data ?? []).map((p) => ({
      id: p.id,
      name: p.display_name,
      status: p.username ?? "No username",
      detail: `ID ${p.id}${p.bio ? " · " + p.bio : ""}`,
      createdAt: p.created_at,
      userId: p.id,
    }));
  } else if (["chatrooms", "room-moderators"].includes(input.section)) {
    const response = await admin
      .from("chat_rooms")
      .select("id,name,visibility,description,created_at")
      .is("archived_at", null)
      .ilike("name", `%${search}%`)
      .order("sort_order")
      .order("id")
      .range(start, end);
    check(response.error);
    result.rows = (response.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      status: p.visibility,
      detail: p.description ?? "",
      createdAt: p.created_at,
      roomId: p.id,
    }));
  } else if (input.section === "staff") {
    let query = admin
      .from("user_roles")
      .select("id,user_id,role,created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, end);
    const filter = search.toLowerCase();
    if (uuid.test(input.search.trim())) query = query.eq("user_id", input.search.trim());
    else if (filter === "admin" || filter === "moderator" || filter === "user")
      query = query.eq("role", filter);
    else if (filter)
      return {
        ...result,
        message: "Search staff by exact role (admin, moderator or user) or user ID.",
      };
    const response = await query;
    check(response.error);
    result.rows = (response.data ?? []).map((p) => ({
      id: p.id,
      name: p.user_id,
      status: p.role,
      detail: "Global platform role",
      createdAt: p.created_at,
      userId: p.user_id,
    }));
  } else if (["reports", "moderation"].includes(input.section)) {
    let query = admin
      .from("chat_reports")
      .select("id,reason,status,created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range(start, end);
    if (["open", "reviewing", "resolved", "dismissed"].includes(input.filter))
      query = query.eq("status", input.filter as "open" | "reviewing" | "resolved" | "dismissed");
    if (uuid.test(input.search.trim())) query = query.eq("id", input.search.trim());
    else if (search) query = query.ilike("reason", `%${search}%`);
    const response = await query;
    check(response.error);
    result.rows = (response.data ?? []).map((p) => ({
      id: p.id,
      name: "Chat report",
      status: p.status,
      detail: p.reason,
      createdAt: p.created_at,
    }));
  } else
    return {
      ...result,
      ready: false,
      message:
        "This administrative service is unavailable. No records or settings have been changed.",
    };
  result.hasMore = result.rows.length > 30;
  result.rows = result.rows.slice(0, 30);
  return result;
}
