import { expect, it } from "vitest";
import { signGuestGatewayTicket } from "@/lib/chat/gateway-ticket";
import { verifyGuestGatewayTicket } from "../../services/chat-gateway/protocol.js";

const guestId = "11111111-1111-4111-8111-111111111111";
const nonce = "22222222-2222-4222-8222-222222222222";
const secret = "shared-test-secret-that-is-long-enough-32";

it("signs a guest ticket the gateway verifies without exposing the guest cookie", async () => {
  const now = 1_700_000_000;
  const signed = await signGuestGatewayTicket(guestId, secret, now, nonce);
  const consumed = new Set<string>();
  const verified = verifyGuestGatewayTicket(
    signed.ticket,
    secret,
    now + 1,
    (ticketNonce: string) => {
      if (consumed.has(ticketNonce)) return false;
      consumed.add(ticketNonce);
      return true;
    },
  );
  expect(signed.expiresAt).toBe(now + 30);
  expect(verified).toEqual({ guestId, expiresAt: now + 30, nonce });
  expect(signed.ticket).not.toContain("yz_guest");
});
