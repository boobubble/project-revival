import { isIP } from "node:net";

export function readConfiguration(env, { ephemeralPort = false } = {}) {
  const port = Number(env.PORT ?? 3002);
  const host = env.HOST ?? "127.0.0.1";
  if (!Number.isInteger(port) || port < (ephemeralPort ? 0 : 1) || port > 65535 || !isIP(host))
    throw new Error("Invalid gateway bind address or port.");
  let url;
  try {
    url = new URL(env.SUPABASE_URL);
  } catch {
    throw new Error("Invalid Supabase URL.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Supabase URL must be an HTTPS origin.");
  const origins = (env.CHAT_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (!origins.length || origins.length > 20) throw new Error("Configure exact allowed origins.");
  for (const origin of origins) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("Invalid allowed origin.");
    }
    if (
      parsed.origin !== origin ||
      !["https:", "http:"].includes(parsed.protocol) ||
      (parsed.protocol === "http:" &&
        !["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
    )
      throw new Error("Allowed origins require HTTPS, except local development.");
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_PUBLISHABLE_KEY)
    throw new Error("Private gateway credentials are incomplete.");
  const path = env.CHAT_PATH ?? "/chat";
  if (
    !/^\/[a-zA-Z0-9/_-]{1,80}$/.test(path) ||
    path.endsWith("/") ||
    ["/health", "/ready"].includes(path)
  )
    throw new Error("Invalid WebSocket path.");
  const authMode = env.CHAT_AUTH_MODE ?? "jwks";
  if (!["jwks", "auth-server"].includes(authMode))
    throw new Error("Unsupported authentication mode.");
  if (env.CHAT_GUESTS_ENABLED !== undefined && !["true", "false"].includes(env.CHAT_GUESTS_ENABLED))
    throw new Error("Invalid guest activation flag.");
  if (
    env.CHAT_GUESTS_ENABLED === "true" &&
    (!env.CHAT_GATEWAY_TICKET_SECRET || env.CHAT_GATEWAY_TICKET_SECRET.length < 32)
  )
    throw new Error("Guest ticket secret is required for opt-in guest transport.");
  return { port, host, url: url.origin, origins: new Set(origins), path, authMode };
}
