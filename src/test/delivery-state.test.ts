import { it, expect } from "vitest";
import { deliveryLabel, parseDeliveryStates } from "@/lib/chat/delivery-state";
it("socket acceptance never implies device receipt or read", () => {
  expect(deliveryLabel(undefined, false)).toBe("Saved");
  expect(
    deliveryLabel({ recipientCount: 0, deviceCount: 0, readCount: 0, serverAccepted: true }, false),
  ).toBe("Server accepted");
});
it("DM and group receipts distinguish recipient identities from devices", () => {
  const state = parseDeliveryStates([
    { message_id: "m", recipient_count: "1", device_count: "2", read_count: "0" },
  ])["m"];
  expect(deliveryLabel(state, false)).toBe("Received on recipient device");
  expect(deliveryLabel(state, true)).toBe("Received by 1 members");
  expect(state?.deviceCount).toBe(2);
});
it("read requires a durable pointer, invalid counts are rejected", () => {
  expect(deliveryLabel({ recipientCount: 1, deviceCount: 2, readCount: 1 }, false)).toBe("Read");
  expect(
    parseDeliveryStates([
      { message_id: "bad", recipient_count: -1, device_count: 0, read_count: 0 },
    ]),
  ).toEqual({});
});
