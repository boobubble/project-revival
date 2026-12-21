import { describe, expect, it, vi } from "vitest";
import { publishPersistedHint } from "@/lib/chat/persisted-hint";

const row = { id: "10000000-0000-4000-8000-000000000001", seq: 21 };
describe("persisted private-topic hints", () => {
  it("publishes only persisted identifiers, never message content", async () => {
    const send = vi.fn().mockResolvedValue("ok");
    await publishPersistedHint({ state: "joined", send }, {
      ...row,
      body: "private",
    } as typeof row);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "broadcast",
      event: "message",
      payload: { ...row, op: "insert" },
    });
  });
  it("does not fall back to HTTP when the socket is disconnected", async () => {
    const send = vi.fn();
    await publishPersistedHint({ state: "closed", send }, row);
    await publishPersistedHint(null, row);
    expect(send).not.toHaveBeenCalled();
  });
  it("rejects local optimistic IDs and invalid sequence numbers", async () => {
    const send = vi.fn();
    await publishPersistedHint({ state: "joined", send }, { ...row, id: "local-pending" });
    await publishPersistedHint({ state: "joined", send }, { ...row, seq: Infinity });
    expect(send).not.toHaveBeenCalled();
  });
  it("keeps a socket failure independent of persistence acknowledgment", async () => {
    const send = vi.fn().mockRejectedValue(new Error("disconnected"));
    await expect(publishPersistedHint({ state: "joined", send }, row)).resolves.toBeUndefined();
  });
});
