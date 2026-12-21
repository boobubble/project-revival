import { createRemoteJWKSet, jwtVerify, decodeJwt } from "jose";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function createAccountVerifier(
  url,
  auth,
  keySet = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`)),
  mode = "jwks",
) {
  if (!["jwks", "auth-server"].includes(mode)) throw new Error("invalid_auth_mode");
  return async (token) => {
    if (typeof token !== "string" || token.length > 8192) throw new Error("invalid_token");
    // Legacy symmetric signing is verified by Supabase Auth, never with a browser secret.
    const online = mode === "auth-server" ? await auth.getUser(token) : null;
    if (online && (online.error || !online.data?.user)) throw new Error("invalid_session");
    const payload =
      mode === "auth-server"
        ? decodeJwt(token)
        : (
            await jwtVerify(token, keySet, {
              algorithms: ["ES256", "RS256"],
              issuer: `${url}/auth/v1`,
              audience: "authenticated",
              requiredClaims: ["sub", "exp", "iat", "role"],
            })
          ).payload;
    if (
      typeof payload.sub !== "string" ||
      !UUID.test(payload.sub) ||
      payload.iss !== `${url}/auth/v1` ||
      !(
        payload.aud === "authenticated" ||
        (Array.isArray(payload.aud) && payload.aud.includes("authenticated"))
      ) ||
      typeof payload.exp !== "number" ||
      payload.exp <= Date.now() / 1000 ||
      typeof payload.iat !== "number" ||
      payload.iat > Date.now() / 1000 + 30 ||
      payload.role !== "authenticated" ||
      payload.is_anonymous === true
    )
      throw new Error("invalid_identity");
    // Online verification catches revoked accounts/sessions; fail closed on provider failures.
    const { data, error } = online ?? (await auth.getUser(token));
    if (error || data?.user?.id !== payload.sub || data.user.is_anonymous)
      throw new Error("invalid_session");
    return { userId: payload.sub, expiresAt: payload.exp };
  };
}
