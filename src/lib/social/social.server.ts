import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { loadVisibleXp } from "./xp.server";
import {
  actionSchema,
  canPerformAction,
  competitionProgressSchema,
  type CompetitionProgress,
  emptyPage,
  isMissingContract,
  pageSchema,
  normalizeSocialPageDto,
  type PageInput,
  type SocialAction,
  type SocialPage,
} from "./contracts";

type Client = SupabaseClient<Database>;
type RpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};
// Sole boundary for unapplied, documented social RPC contracts. Never cast row data without validation.
async function socialRpc(client: Client, name: string, args: Record<string, unknown>) {
  return (client as unknown as RpcClient).rpc(name, args);
}
function receivedType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}
export async function requirePlatformAdmin(client: Client) {
  const { data, error } = await client.rpc("current_user_has_role", { _role: "admin" });
  if (error || data !== true) throw new Error("Administrator access is required.");
}
export async function loadSocialPage(
  client: Client,
  userId: string,
  input: PageInput,
): Promise<SocialPage> {
  if (input.admin) await requirePlatformAdmin(client);
  const { data, error } = await socialRpc(client, "social_page", {
    _section: input.section,
    _search: input.search,
    _page: input.page,
    _filter: input.filter,
    _entry_id: input.entryId ?? null,
    _period: input.period,
    _admin: input.admin,
  });
  if (!error) {
    const dto = normalizeSocialPageDto(data);
    const parsed = import.meta.env.DEV
      ? pageSchema.safeParse(dto, { reportInput: true })
      : pageSchema.safeParse(dto);
    if (!parsed.success) {
      console.error("[Social] social_page DTO validation failed:", {
        issues: parsed.error.issues.map((issue) => {
          const summary = {
            code: issue.code,
            // Flatten the Zod path so Vercel structured logs show the exact failing DTO field.
            path: issue.path.length ? issue.path.join(".") : "root",
            message: issue.message,
          };
          if (!import.meta.env.DEV) return summary;
          return {
            ...summary,
            expected: issue.code === "invalid_type" ? issue.expected : null,
            receivedType: issue.code === "invalid_type" ? receivedType(issue.input) : null,
          };
        }),
        section: input.section,
      });
      const first = parsed.error.issues[0];
      throw new Error(
        `This section could not be loaded (dto: ${first ? `${first.path.join(".") || "root"}: ${first.message}` : "mismatch"}). Please retry.`,
      );
    }
    if (input.section === "leaderboard" && input.period !== "all") {
      const totals = await loadVisibleXp(client, parsed.data.profiles.map((p) => p.id));
      const byId = new Map(totals.map((p) => [p.id, p.xp]));
      parsed.data.profiles = parsed.data.profiles.map((p) => ({ ...p, totalXp: byId.get(p.id) ?? null }));
    }
    // Use current profile relationships for visible authors; never unmask confessions.
    const authors = [...new Set([...parsed.data.entries.flatMap((e) => e.authorId ? [e.authorId] : []), ...parsed.data.comments.map((c) => c.authorId)])];
    if (authors.length) {
      const current = await client.from("profiles").select("id,display_name").in("id", authors);
      if (!current.error) {
        const names = new Map((current.data ?? []).map((p) => [p.id, p.display_name]));
        parsed.data.entries = parsed.data.entries.map((e) => ({ ...e, authorName: e.kind !== "confession" && e.authorId ? names.get(e.authorId) ?? e.authorName : e.authorName }));
        parsed.data.comments = parsed.data.comments.map((c) => ({ ...c, authorName: names.get(c.authorId) ?? c.authorName }));
      }
    }
    return parsed.data;
  }
  if (!isMissingContract(error)) {
    console.error("[Social] social_page RPC failed:", { code: error.code ?? "unknown", message: error.message, section: input.section });
    throw new Error(`This section could not be loaded (${error.code ?? "rpc"}: ${error.message}). Please retry.`);
  }
  const result = emptyPage(
    "This service is not available yet. Your existing data has not been changed.",
  );
  if (["profile", "find-friends", "home"].includes(input.section)) {
    let query = client
      .from("profiles")
      .select("id,display_name,username,bio,avatar_url,gender")
      .order("display_name")
      .order("id")
      .range(input.page * 30, input.page * 30 + 30);
    if (input.section === "profile" || input.section === "home") query = query.eq("id", userId);
    else if (input.search)
      query = query.ilike("display_name", `%${input.search.replace(/[%_\\]/g, "")}%`);
    const profileResult = await query;
    if (profileResult.error) {
      console.error("[Social] profiles fallback query failed:", {
        code: profileResult.error.code ?? "unknown",
      });
      throw new Error("Profiles could not be loaded. Please retry.");
    }
    const profiles = (profileResult.data ?? []).slice(0, 30);
    const totals = await loadVisibleXp(client, profiles.map((p) => p.id));
    const byId = new Map(totals.map((p) => [p.id, p.xp]));
    if (totals.some((p) => p.xp === null))
      throw new Error("Profile XP could not be loaded. Please retry.");
    result.profiles = profiles.map((p) => {
      const xp = byId.get(p.id);
      if (xp == null) throw new Error("Profile XP could not be loaded. Please retry.");
      return {
      id: p.id,
      name: p.display_name,
      username: p.username,
      bio: p.bio,
      avatarUrl: p.avatar_url,
      gender: p.gender,
      friendship: "none",
      xp,
      trendingScore: 0,
    }; });
    result.hasMore = (profileResult.data?.length ?? 0) > 30;
    if (input.section === "profile") {
      const ownXp = byId.get(userId);
      if (ownXp == null) throw new Error("Profile XP could not be loaded. Please retry.");
      result.xp = ownXp;
      result.ready = true;
      result.message = null;
    }
  }
  return result;
}
export async function executeSocialAction(client: Client, action: SocialAction) {
  const checked = actionSchema.parse(action);
  if (
    !canPerformAction(checked.action, false) ||
    (checked.action === "create" &&
      ["competition", "announcement", "live"].includes(checked.kind ?? ""))
  )
    await requirePlatformAdmin(client);
  // backgroundId is sent so poems keep their background once proposal 07 is applied. The live
  // contract before that rejects the key as invalid_payload (raised before any write or idempotency
  // record), so the save is retried once without it and reported as backgroundSaved: false.
  const call = (payload: Record<string, unknown>) =>
    socialRpc(client, "social_execute", { _action: checked.action, _payload: payload });
  let backgroundSaved: boolean | null = "backgroundId" in checked ? true : null;
  let { data, error } = await call(checked);
  if (error && backgroundSaved && error.message === "invalid_payload") {
    const { backgroundId: _withheld, ...payload } = checked;
    ({ data, error } = await call(payload));
    backgroundSaved = false;
  }
  if (error) {
    console.error("[social_execute] failed", {
      action: checked.action,
      code: error.code ?? null,
      message: error.message.slice(0, 120),
    });
    if (isMissingContract(error))
      return {
        ok: false as const,
        error: "This service needs the reviewed infrastructure before changes can be saved.",
      };
    throw new Error("The change could not be saved. Please retry.");
  }
  return {
    ok: true as const,
    data: z.object({ id: z.string().uuid().nullable(), saved: z.literal(true) }).parse(data),
    backgroundSaved,
  };
}

/** Caller-scoped competition progress. Null while proposal 08 is unapplied; never a made-up value. */
export async function loadCompetitionProgress(client: Client): Promise<CompetitionProgress | null> {
  const { data, error } = await socialRpc(client, "social_competition_progress", {});
  if (!error) return competitionProgressSchema.parse(data);
  if (isMissingContract(error)) return null;
  console.error("[social_competition_progress] failed", {
    code: error.code ?? null,
    message: error.message.slice(0, 120),
  });
  throw new Error("Competition progress could not be loaded. Please retry.");
}
