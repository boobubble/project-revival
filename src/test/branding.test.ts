import { describe, expect, it } from "vitest";
import { validateLogo, LOGO_MAX_BYTES } from "@/lib/branding";
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
describe("logo validation", () => {
  it("accepts PNG bytes without prescribing an aspect ratio", () =>
    expect(validateLogo("image/png", 100, png)).toBeNull());
  it("accepts JPEG bytes", () =>
    expect(validateLogo("image/jpeg", 100, new Uint8Array([255, 216, 255]))).toBeNull());
  it("accepts WebP bytes", () =>
    expect(
      validateLogo("image/webp", 100, new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])),
    ).toBeNull());
  it("rejects a file with a forged image MIME", () =>
    expect(
      validateLogo("image/png", 100, new Uint8Array([60, 115, 99, 114, 105, 112, 116])),
    ).toContain("contents"));
  it("rejects unsupported SVG uploads", () =>
    expect(validateLogo("image/svg+xml", 100, png)).toContain("PNG, JPEG or WebP"));
  it("rejects oversized uploads", () =>
    expect(validateLogo("image/png", LOGO_MAX_BYTES + 1, png)).toContain("2 MiB"));
  it("rejects empty uploads", () => expect(validateLogo("image/png", 0, png)).toContain("2 MiB"));
});
