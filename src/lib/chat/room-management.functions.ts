import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { roomActionSchema, roomDetailsSchema } from "./room-contracts";
import { isMissingContract } from "@/lib/social/contracts";

export const getRoomDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    z
      .object({
        roomId: z.string().uuid(),
        page: z.number().int().min(0).max(10000).default(0),
        search: z.string().trim().max(100).default(""),
      })
      .parse(value),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const room = await context.supabase
      .from("chat_rooms")
      .select("id,name,description,topic,visibility,owner_id")
      .eq("id", data.roomId)
      .is("archived_at", null)
      .maybeSingle();
    const access = await context.supabase.rpc("chat_can_read_room", { _room_id: data.roomId });
    if (room.error || access.error || !room.data || access.data !== true)
      throw new Error("Room details are unavailable for this account.");
    const members = await context.supabase
      .from("chat_room_members")
      .select("user_id,role,joined_at")
      .eq("room_id", data.roomId)
      .order("joined_at")
      .order("user_id")
      .range(data.page * 30, data.page * 30 + 30);
    if (members.error) throw new Error("The member roster could not be loaded.");
    const ids = (members.data ?? []).slice(0, 30).map((m) => m.user_id);
    const profiles = ids.length
      ? await context.supabase.from("profiles").select("id,display_name").in("id", ids)
      : { data: [], error: null };
    if (profiles.error) throw new Error("Member profiles could not be loaded.");
    const names = new Map((profiles.data ?? []).map((p) => [p.id, p.display_name]));
    const admin = await context.supabase.rpc("current_user_has_role", { _role: "admin" });
    if (admin.error) throw new Error("Room permissions could not be checked.");
    return roomDetailsSchema.parse({
      ...room.data,
      ownerId: room.data.owner_id,
      members: (members.data ?? [])
        .slice(0, 30)
        .map((m) => ({
          userId: m.user_id,
          name: names.get(m.user_id) ?? "Yaarzo member",
          role: m.role,
          joinedAt: m.joined_at,
        }))
        .filter((m) => m.name.toLowerCase().includes(data.search.toLowerCase())),
      hasMore: (members.data?.length ?? 0) > 30,
      canManage: room.data.owner_id === context.userId || admin.data === true,
    });
  });

export const manageRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => roomActionSchema.parse(value))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    // This is an explicitly documented proposal boundary, not an invented existing RPC.
    const client = context.supabase as unknown as {
      rpc: (
        name: string,
        args: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
    };
    const result = await client.rpc("yaarzo_manage_room", { _action: data.action, _payload: data });
    if (result.error)
      return {
        ok: false as const,
        error: isMissingContract(result.error)
          ? "Room editing and ownership changes need the reviewed room-management service. Nothing was changed."
          : "The room change could not be saved. Check your permissions and retry.",
      };
    return { ok: true as const, data: z.object({ saved: z.literal(true) }).parse(result.data) };
  });
