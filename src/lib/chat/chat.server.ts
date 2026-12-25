// Server-only: works out who is calling (verified Supabase session or guest cookie)
// and calls the V5 service-role chat functions with that verified identity.
import {
  getCookie,
  getRequestHeader,
  getRequestIP,
  setResponseHeader,
} from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const GUEST_COOKIE = "yz_guest";

export type Actor =
  | { kind: "user"; userId: string; guestId: null; name: string }
  | { kind: "guest"; userId: null; guestId: string; name: string; gender: string | null }
  | { kind: "none"; userId: null; guestId: null };

export async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newGuestToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function ipHash(): Promise<string | null> {
  const ip = getRequestIP({ xForwardedFor: true });
  return ip ? sha256Hex(`yaarzo:${ip}`) : null;
}

type GuestRow = { id: string; nickname: string; gender: string | null };

async function verifyBearer(): Promise<string | null> {
  const header = getRequestHeader("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  if (token.split(".").length !== 3) return null;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  // Revalidate on every request. A cached identity can outlive token expiry or
  // account changes; chat writes must never reuse a previous request's identity.
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user?.id) return null;
  return data.user.id;
}

export async function resolveActor(loadProfile = true): Promise<Actor> {
  setResponseHeader("Cache-Control", "private, no-store");
  const userId = await verifyBearer();
  if (userId) {
    // Message RPCs authorize current profile/membership themselves. Only
    // identity screens need this extra display-name lookup.
    if (!loadProfile) return { kind: "user", userId, guestId: null, name: "Yaarzo user" };
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle();
    return { kind: "user", userId, guestId: null, name: data?.display_name ?? "Yaarzo user" };
  }
  const token = getCookie(GUEST_COOKIE);
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    const tokenHash = await sha256Hex(token);
    // Guest revocation must take effect on the next request, not after a cache TTL.
    const { data } = await supabaseAdmin.rpc("chat_resolve_guest_session", {
      _token_hash: tokenHash,
    });
    const raw = Array.isArray(data) ? data[0] : null;
    const row: GuestRow | null = raw
      ? { id: raw.id, nickname: raw.nickname, gender: raw.gender ?? null }
      : null;
    if (row)
      return {
        kind: "guest",
        userId: null,
        guestId: row.id,
        name: row.nickname,
        gender: row.gender,
      };
  }
  return { kind: "none", userId: null, guestId: null };
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export function fail(message: string): { ok: false; error: string } {
  return { ok: false, error: message };
}

// Untyped RPC helper: the generated types cover these functions, but optional
// arguments are easier to pass through one loose signature.
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await (
    supabaseAdmin as unknown as {
      rpc: (
        f: string,
        a: Record<string, unknown>,
      ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    }
  ).rpc(fn, args);
  if (error) {
    if (
      !/rate_limited|forbidden|restricted|muted|nickname|guest|dms_|blocked|unavailable|not_found|empty|too_long|owner/.test(
        error.message,
      )
    ) {
      console.error(`[chat] ${fn} failed`, error.message);
    }
    return fail(error.message);
  }
  return { ok: true, data: data as T };
}

export { supabaseAdmin };
