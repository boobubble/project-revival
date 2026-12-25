export function verifyGuestGatewayTicket(
  ticket: string,
  secret: string,
  nowSeconds: number,
  consumeNonce: (jti: string, expiresAt: number) => boolean,
): { guestId: string; expiresAt: number; nonce: string } | null;
