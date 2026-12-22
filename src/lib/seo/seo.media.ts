import { SEO_MEDIA_MAX_BYTES, SEO_MEDIA_MAX_DIMENSION } from "./seo.constants";

export type SniffedImage = {
  mime: "image/jpeg" | "image/png" | "image/webp" | "image/avif";
  extension: "jpg" | "png" | "webp" | "avif";
  width: number;
  height: number;
};

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));
const u16be = (b: Uint8Array, o: number) => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u32be = (b: Uint8Array, o: number) =>
  (((b[o] ?? 0) << 24) | ((b[o + 1] ?? 0) << 16) | ((b[o + 2] ?? 0) << 8) | (b[o + 3] ?? 0)) >>> 0;
const u24le = (b: Uint8Array, o: number) =>
  (b[o] ?? 0) | ((b[o + 1] ?? 0) << 8) | ((b[o + 2] ?? 0) << 16);

function png(bytes: Uint8Array): SniffedImage | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((value, i) => bytes[i] !== value)) return null;
  if (ascii(bytes, 12, 4) !== "IHDR") return null;
  return { mime: "image/png", extension: "png", width: u32be(bytes, 16), height: u32be(bytes, 20) };
}

function jpeg(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    const length = u16be(bytes, offset + 2);
    if (length < 2) return null;
    const startOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (startOfFrame)
      return {
        mime: "image/jpeg",
        extension: "jpg",
        height: u16be(bytes, offset + 5),
        width: u16be(bytes, offset + 7),
      };
    offset += 2 + length;
  }
  return null;
}

function webp(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP")
    return null;
  const chunk = ascii(bytes, 12, 4);
  let width = 0;
  let height = 0;
  if (chunk === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    width = ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff;
    height = ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff;
  } else if (chunk === "VP8L") {
    if (bytes[20] !== 0x2f) return null;
    const b0 = bytes[21] ?? 0;
    const b1 = bytes[22] ?? 0;
    const b2 = bytes[23] ?? 0;
    const b3 = bytes[24] ?? 0;
    width = 1 + (((b1 & 0x3f) << 8) | b0);
    height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
  } else if (chunk === "VP8X") {
    width = 1 + u24le(bytes, 24);
    height = 1 + u24le(bytes, 27);
  } else return null;
  return { mime: "image/webp", extension: "webp", width, height };
}

function avif(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 32 || ascii(bytes, 4, 4) !== "ftyp") return null;
  const boxLength = Math.min(u32be(bytes, 0), bytes.length);
  let branded = false;
  for (let offset = 8; offset + 4 <= boxLength; offset += 4) {
    if (offset === 12) continue; // minor version
    const brand = ascii(bytes, offset, 4);
    if (brand === "avif" || brand === "avis") branded = true;
  }
  if (!branded) return null;
  const limit = Math.min(bytes.length - 20, 512 * 1024);
  for (let offset = boxLength; offset < limit; offset += 1) {
    if (bytes[offset] === 0x69 && ascii(bytes, offset, 4) === "ispe")
      return {
        mime: "image/avif",
        extension: "avif",
        width: u32be(bytes, offset + 8),
        height: u32be(bytes, offset + 12),
      };
  }
  return null;
}

/**
 * Identifies an image from its own bytes, never from a file name or the type a browser reports.
 * Anything that is not JPEG, PNG, WebP or AVIF, including SVG and other text formats, returns null.
 */
export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  const found = png(bytes) ?? jpeg(bytes) ?? webp(bytes) ?? avif(bytes);
  if (!found) return null;
  if (
    !Number.isInteger(found.width) ||
    !Number.isInteger(found.height) ||
    found.width < 1 ||
    found.height < 1 ||
    found.width > SEO_MEDIA_MAX_DIMENSION ||
    found.height > SEO_MEDIA_MAX_DIMENSION
  )
    return null;
  return found;
}

export type MediaCheck = { ok: true; image: SniffedImage } | { ok: false; error: string };

export function checkUploadedImage(bytes: Uint8Array, label: string): MediaCheck {
  if (bytes.length === 0) return { ok: false, error: `The ${label} file is empty.` };
  if (bytes.length > SEO_MEDIA_MAX_BYTES)
    return { ok: false, error: `The ${label} file is larger than 15 MB.` };
  const image = sniffImage(bytes);
  if (!image)
    return {
      ok: false,
      error: `The ${label} file is not a valid JPEG, PNG, WebP or AVIF image. SVG files are not accepted.`,
    };
  return { ok: true, image };
}

/** A resized copy must keep the proportions of the original. */
export function sameAspect(a: SniffedImage, b: SniffedImage): boolean {
  return Math.abs(a.width / a.height - b.width / b.height) < 0.02 && b.width <= a.width;
}

export function seoMediaPaths(id: string, original: SniffedImage, hasAvif: boolean) {
  return {
    originalPath: `media/${id}/original.${original.extension}`,
    webpPath: `media/${id}/image.webp`,
    avifPath: hasAvif ? `media/${id}/image.avif` : null,
  };
}

const PUBLIC_PATH =
  /^media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/image\.(webp|avif)$/;
/** Storage path → address under the public image route, or null for anything that is not an optimized copy. */
export function seoPublicMediaUrl(path: string | null, route: string): string | null {
  if (!path) return null;
  const match = PUBLIC_PATH.exec(path);
  return match ? `${route}/${match[1]}/image.${match[2]}` : null;
}
/** Route splat → storage path. Rejects everything except `<uuid>/image.webp|avif`. */
export function seoPublicMediaPath(splat: string): { path: string; type: string } | null {
  const candidate = `media/${splat}`;
  const match = PUBLIC_PATH.exec(candidate);
  if (!match) return null;
  return { path: candidate, type: match[2] === "avif" ? "image/avif" : "image/webp" };
}
