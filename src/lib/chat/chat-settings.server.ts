// Server-only: calls the admin settings functions in the database as the
// signed-in user, so the database checks the admin role with auth.uid().
import type { AdminResult } from "./chat-settings";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
};

const settingLabels: Record<string, string> = {
  kick_minutes: "Kick / temporary ban length",
  guest_session_hours: "Guest session length",
  message_edit_window_minutes: "Edit window",
  message_edit_mode: "Message editing",
  allow_guests: "Room guest access",
};

function mapError(error: {
  message: string;
  code?: string;
}): Exclude<AdminResult<never>, { ok: true }> {
  const msg = error.message ?? "";
  if (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    /could not find the function|does not exist/i.test(msg)
  ) {
    return {
      ok: false,
      reason: "not_installed",
      message: "Chat settings aren't installed in the database yet.",
    };
  }
  if (/forbidden|permission denied/i.test(msg)) {
    return {
      ok: false,
      reason: "forbidden",
      message: "Only admins can view or change chat settings.",
    };
  }
  const invalid = /invalid_setting:([\w.]+)/.exec(msg);
  if (invalid) {
    const key = invalid[1] ?? "";
    const name = settingLabels[key] ?? key.replace(/^rate_limits\./, "").replace(/[._]/g, " ");
    return { ok: false, reason: "invalid", message: `That value isn't allowed for "${name}".` };
  }
  console.error("[chat-settings] database error", error.code, msg);
  return {
    ok: false,
    reason: "unavailable",
    message: "Chat settings are unavailable right now. Try again shortly.",
  };
}

export async function callAdminRpc<T>(
  client: unknown,
  fn: string,
  args: Record<string, unknown> | undefined,
  parse: (data: unknown) => T,
): Promise<AdminResult<T>> {
  const { data, error } = await (client as RpcClient).rpc(fn, args);
  if (error) return mapError(error);
  try {
    return { ok: true, data: parse(data) };
  } catch (e) {
    console.error("[chat-settings] unexpected response shape", e);
    return {
      ok: false,
      reason: "unavailable",
      message: "Chat settings returned an unexpected response.",
    };
  }
}
