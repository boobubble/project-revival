import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const mock = vi.hoisted(() => ({
  from: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mock.from } }));
import { mergeVerifiedUserPreferences } from "@/lib/themes.server";
beforeEach(() => {
  vi.clearAllMocks();
  const query = { eq: mock.eq, maybeSingle: mock.read };
  mock.eq.mockReturnValue(query);
  mock.from.mockReturnValue({ select: () => query, update: mock.update });
  mock.update.mockReturnValue({
    eq: (key: string, value: unknown) => {
      mock.eq(key, value);
      return {
        eq: (k: string, v: unknown) => {
          mock.eq(k, v);
          return { select: mock.write };
        },
      };
    },
  });
});
const client = (value: unknown) => value as SupabaseClient<Database>;
describe("secure preference merging", () => {
  it("rejects restricted callers before privileged reads", async () => {
    await expect(
      mergeVerifiedUserPreferences(
        client({ rpc: vi.fn().mockResolvedValue({ data: true, error: null }) }),
        "user",
        { yaarzo_theme_application: "light" },
      ),
    ).rejects.toThrow("Settings cannot be saved");
    expect(mock.from).not.toHaveBeenCalled();
  });
  it("retries a concurrent edit without losing the latest notification settings", async () => {
    mock.read
      .mockResolvedValueOnce({
        data: { settings: { messages: true }, updated_at: "v1" },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { settings: { messages: false }, updated_at: "v2" },
        error: null,
      });
    mock.write
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ user_id: "user" }], error: null });
    await mergeVerifiedUserPreferences(
      client({ rpc: vi.fn().mockResolvedValue({ data: false, error: null }) }),
      "user",
      { yaarzo_theme_application: "light" },
    );
    expect(mock.update).toHaveBeenLastCalledWith({
      settings: { messages: false, yaarzo_theme_application: "light" },
    });
    expect(mock.eq).toHaveBeenCalledWith("user_id", "user");
    expect(mock.eq).toHaveBeenCalledWith("updated_at", "v2");
  });
});
