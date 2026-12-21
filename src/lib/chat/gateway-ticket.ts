const encoder = new TextEncoder();
const GUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GUEST_TICKET_TTL_SECONDS = 30;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export async function signGuestGatewayTicket(
  guestId: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  nonce = crypto.randomUUID(),
): Promise<{ ticket: string; expiresAt: number }> {
  if (!GUEST_ID_PATTERN.test(guestId) || secret.length < 32) {
    throw new Error("Guest gateway ticket is not configured.");
  }

  const expiresAt = nowSeconds + GUEST_TICKET_TTL_SECONDS;
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        aud: "yaarzo-chat-gateway",
        exp: expiresAt,
        iat: nowSeconds,
        iss: "yaarzo-app",
        jti: nonce,
        sub: guestId,
        typ: "guest",
      }),
    ),
  );
  const signingInput = `v1.${payload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput)),
  );
  return { ticket: `${signingInput}.${toBase64Url(signature)}`, expiresAt };
}