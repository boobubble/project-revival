import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = { upload: vi.fn(), remove: vi.fn(), download: vi.fn() };
const upsert = vi.fn();
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (value: unknown) => value;
    const b = {
      middleware: () => b,
      inputValidator: (v: (value: unknown) => unknown) => ((validate = v), b),
      handler: (h: (i: unknown) => unknown) => (i: { data?: unknown; context: unknown }) =>
        h({ ...i, data: validate(i.data) }),
    };
    return b;
  },
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: { from: () => storage },
    from: () => ({
      upsert: (...args: unknown[]) => {
        upsert(...args);
        return {
          select: () => ({
            single: async () => ({ data: { updated_at: "2026-12-22T00:00:00.000Z" }, error: null }),
          }),
        };
      },
    }),
  },
}));
import { DEFAULT_BRAND, LOGO_OBJECT, logoHref, logoMime } from "@/lib/branding";
import { bytesToBase64 } from "@/lib/favicon";
import { resetAdminLogo, saveAdminLogo } from "@/lib/branding.functions";
import { loadLogo } from "@/lib/branding.server";

type Ctx = {
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
  data?: unknown;
};
const save = saveAdminLogo as unknown as (i: Ctx) => Promise<{ custom: boolean; version: number }>;
const reset = resetAdminLogo as unknown as (i: Ctx) => Promise<{ custom: boolean }>;
const as = (admin: boolean) => ({
  userId: "u1",
  supabase: { rpc: vi.fn().mockResolvedValue({ data: admin, error: null }) },
});
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
const jpeg = new Uint8Array([255, 216, 255, 224, 0, 16]);
const script = new TextEncoder().encode("<svg><script>x()</script></svg>");

beforeEach(() => {
  vi.clearAllMocks();
  storage.upload.mockResolvedValue({ error: null });
  storage.remove.mockResolvedValue({ error: null });
});

describe("saved website logo", () => {
  it("uses the built-in logo until one is saved, then a versioned address", () => {
    expect(logoHref(undefined)).toBe(DEFAULT_BRAND.logoUrl);
    expect(logoHref({ custom: false, version: 0 })).toBe(DEFAULT_BRAND.logoUrl);
    expect(logoHref({ custom: true, version: 1 })).not.toBe(logoHref({ custom: true, version: 2 }));
  });
  it("decides the image type from the bytes", () => {
    expect(logoMime(png)).toBe("image/png");
    expect(logoMime(jpeg)).toBe("image/jpeg");
    expect(logoMime(script)).toBeNull();
  });
  it("refuses a non-admin before anything is stored or removed", async () => {
    const data = { image: bytesToBase64(png) };
    await expect(save({ context: as(false), data })).rejects.toThrow("Administrator access");
    await expect(reset({ context: as(false) })).rejects.toThrow("Administrator access");
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("refuses an admin upload that is not a PNG, JPEG or WebP", async () => {
    const data = { image: bytesToBase64(script) };
    await expect(save({ context: as(true), data })).rejects.toThrow(/PNG, JPEG or WebP/);
    expect(storage.upload).not.toHaveBeenCalled();
  });
  it("saves and removes a verified admin's logo on its own path", async () => {
    const saved = await save({ context: as(true), data: { image: bytesToBase64(jpeg) } });
    expect(saved).toEqual({ custom: true, version: Date.parse("2026-12-22T00:00:00.000Z") });
    expect(storage.upload.mock.calls[0]?.[0]).toBe(LOGO_OBJECT);
    expect(storage.upload.mock.calls[0]?.[2]).toMatchObject({ contentType: "image/jpeg" });
    await expect(reset({ context: as(true) })).resolves.toEqual({ custom: false, version: 0 });
    expect(storage.remove).toHaveBeenCalledWith([LOGO_OBJECT]);
    expect(upsert.mock.calls.map((call) => (call[0] as { value: boolean }).value)).toEqual([
      true,
      false,
    ]);
  });
  it("never serves stored bytes that are not an image", async () => {
    const stored = (bytes: Uint8Array) => ({
      data: { arrayBuffer: async () => bytes.slice().buffer },
      error: null,
    });
    storage.download.mockResolvedValue(stored(script));
    await expect(loadLogo()).resolves.toBeNull();
    storage.download.mockResolvedValue(stored(png));
    await expect(loadLogo()).resolves.toMatchObject({ type: "image/png" });
  });
});
