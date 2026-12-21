import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  getBucket: vi.fn(),
  query: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/chat/chat.server", () => ({
  rpc: mocks.rpc,
  supabaseAdmin: {
    storage: { getBucket: mocks.getBucket, from: () => ({ remove: mocks.remove }) },
    from: () => ({ select: () => ({ eq: () => ({ limit: mocks.query }) }) }),
  },
}));
import {
  attachmentStorageReady,
  canReadAttachment,
  removeUnassociatedUpload,
} from "@/lib/chat/attachment-access.server";
const user = {
  kind: "user" as const,
  userId: "11111111-1111-4111-8111-111111111111",
  guestId: null,
  name: "Alice",
};
const path = `u/${user.userId}/22222222-2222-4222-8222-222222222222.png`;

beforeEach(() => {
  vi.clearAllMocks();
});
describe("attachment authorization", () => {
  it("fails closed for missing or public buckets", async () => {
    mocks.getBucket.mockResolvedValue({ data: null, error: { message: "missing" } });
    expect(await attachmentStorageReady()).toBe(false);
    mocks.getBucket.mockResolvedValue({ data: { public: true }, error: null });
    expect(await attachmentStorageReady()).toBe(false);
    mocks.getBucket.mockResolvedValue({ data: { public: false }, error: null });
    expect(await attachmentStorageReady()).toBe(true);
  });
  it("uses the verified actor and database read check for retrieval", async () => {
    mocks.rpc.mockResolvedValue({ ok: true, data: true });
    expect(await canReadAttachment(user, path)).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("chat_can_view_attachment", {
      _storage_path: path,
      _user_id: user.userId,
      _guest_id: null,
    });
    mocks.rpc.mockResolvedValue({ ok: true, data: false });
    expect(await canReadAttachment(user, path)).toBe(false);
    mocks.rpc.mockResolvedValue({ ok: false, error: "unavailable" });
    expect(await canReadAttachment(user, path)).toBe(false);
  });
  it("rejects anonymous retrieval without calling the database", async () => {
    expect(await canReadAttachment({ kind: "none", userId: null, guestId: null }, path)).toBe(
      false,
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("never deletes another owner's upload or an associated image", async () => {
    expect(await removeUnassociatedUpload({ ...user, userId: "other" }, path)).toBe(false);
    mocks.query.mockResolvedValue({ data: [{ id: "associated" }], error: null });
    expect(await removeUnassociatedUpload(user, path)).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
  it("retains owned draft bytes until cleanup can be serialized with association", async () => {
    mocks.query.mockResolvedValue({ data: [], error: null });
    mocks.remove.mockResolvedValue({ error: null });
    expect(await removeUnassociatedUpload(user, path)).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
