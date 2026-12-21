import { beforeEach, describe, expect, it, vi } from "vitest";
import { deflateSync } from "node:zlib";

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
            single: async () => ({ data: { updated_at: "2026-12-15T00:00:00.000Z" }, error: null }),
          }),
        };
      },
    }),
  },
}));
import {
  DEFAULT_FAVICON,
  FAVICON_OBJECT,
  bytesToBase64,
  faviconHref,
  faviconSourceKind,
  unsafeSvg,
  validateFaviconPng,
} from "@/lib/favicon";
import { DEFAULT_BRAND } from "@/lib/branding";
import { resetAdminFavicon, saveAdminFavicon } from "@/lib/favicon.functions";

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  return out;
}
function png(width: number, height = width) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", new Uint8Array(deflateSync(new Uint8Array(height * (1 + width * 4))))),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
type Ctx = {
  context: { userId: string; supabase: { rpc: ReturnType<typeof vi.fn> } };
  data?: unknown;
};
const save = saveAdminFavicon as unknown as (
  i: Ctx,
) => Promise<{ custom: boolean; version: number }>;
const reset = resetAdminFavicon as unknown as (i: Ctx) => Promise<{ custom: boolean }>;
const as = (admin: boolean) => ({
  userId: "u1",
  supabase: { rpc: vi.fn().mockResolvedValue({ data: admin, error: null }) },
});

beforeEach(() => {
  vi.clearAllMocks();
  storage.upload.mockResolvedValue({ error: null });
  storage.remove.mockResolvedValue({ error: null });
});

describe("favicon rules", () => {
  it("accepts only a small, square, well-formed PNG", () => {
    expect(validateFaviconPng(png(48))).toBeNull();
    expect(validateFaviconPng(png(48, 32))).toMatch(/square/);
    expect(validateFaviconPng(png(8))).toMatch(/between 16 and 256/);
    expect(validateFaviconPng(png(48).slice(0, -4))).toMatch(/valid PNG/);
    expect(validateFaviconPng(new TextEncoder().encode("<svg onload='x()'>".padEnd(64)))).toMatch(
      /valid PNG/,
    );
    expect(validateFaviconPng(new Uint8Array(70_000))).toMatch(/64 KB/);
  });
  it("recognises PNG, ICO and SVG by content and refuses other files and active SVG", () => {
    expect(faviconSourceKind("a.png", png(32))).toBe("png");
    expect(faviconSourceKind("a.ico", new Uint8Array([0, 0, 1, 0, 1, 0]))).toBe("ico");
    expect(faviconSourceKind("a.svg", new TextEncoder().encode("<svg viewBox='0 0 1 1'/>"))).toBe(
      "svg",
    );
    expect(faviconSourceKind("a.exe", new Uint8Array([77, 90]))).toBeNull();
    expect(faviconSourceKind("a.png", new Uint8Array([77, 90]))).toBeNull();
    expect(unsafeSvg("<svg><script>x</script></svg>")).toBe(true);
    expect(unsafeSvg('<svg onload="x()"/>')).toBe(true);
    expect(unsafeSvg('<svg><image href="https://x.test/a.png"/></svg>')).toBe(true);
    expect(unsafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(#g)"/></svg>')).toBe(
      false,
    );
  });
  it("uses a versioned address for a custom favicon and a default that is not the logo", () => {
    expect(faviconHref({ custom: false, version: 0 })).toBe(DEFAULT_FAVICON);
    expect(faviconHref(undefined)).toBe(DEFAULT_FAVICON);
    expect(faviconHref({ custom: true, version: 1 })).not.toBe(
      faviconHref({ custom: true, version: 2 }),
    );
    expect(DEFAULT_FAVICON).not.toBe(DEFAULT_BRAND.logoUrl);
  });
});

describe("favicon administrator boundary", () => {
  it("refuses a non-admin before anything is stored or removed", async () => {
    const data = { png: bytesToBase64(png(48)) };
    await expect(save({ context: as(false), data })).rejects.toThrow("Administrator access");
    await expect(reset({ context: as(false) })).rejects.toThrow("Administrator access");
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("refuses an admin upload that is not a valid PNG", async () => {
    const data = {
      png: bytesToBase64(new TextEncoder().encode("<svg><script/></svg>".padEnd(64))),
    };
    await expect(save({ context: as(true), data })).rejects.toThrow(/valid PNG/);
    expect(storage.upload).not.toHaveBeenCalled();
  });
  it("saves and removes a verified admin's favicon on its own path", async () => {
    const saved = await save({ context: as(true), data: { png: bytesToBase64(png(48)) } });
    expect(saved).toEqual({ custom: true, version: Date.parse("2026-12-15T00:00:00.000Z") });
    expect(storage.upload.mock.calls[0]?.[0]).toBe(FAVICON_OBJECT);
    await expect(reset({ context: as(true) })).resolves.toEqual({ custom: false, version: 0 });
    expect(storage.remove).toHaveBeenCalledWith([FAVICON_OBJECT]);
    expect(upsert.mock.calls.map((call) => (call[0] as { value: boolean }).value)).toEqual([
      true,
      false,
    ]);
  });
});
