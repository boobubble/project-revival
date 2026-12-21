import { z } from "zod";

// The favicon is configured separately from the website logo (DEFAULT_BRAND); neither reads the other.
export const FAVICON_CONFIG_KEY = "yaarzo_favicon_custom";
export const FAVICON_BUCKET = "chat-attachments";
export const FAVICON_OBJECT = "branding/favicon.png";
export const DEFAULT_FAVICON = "/favicon.png";
export const FAVICON_SIZE = 48;
export const FAVICON_MAX_BYTES = 65_536;
export const FAVICON_SOURCE_MAX_BYTES = 524_288;
export type FaviconState = { custom: boolean; version: number };
export type FaviconSourceKind = "png" | "ico" | "svg";
export const defaultFavicon: FaviconState = { custom: false, version: 0 };

/** The version changes on every save, so browsers fetch the new icon instead of a cached one. */
export function faviconHref(state: FaviconState | null | undefined): string {
  return state?.custom ? `/api/public/favicon?v=${state.version}` : DEFAULT_FAVICON;
}

const u32 = (bytes: Uint8Array, at: number) =>
  ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
const tag = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
const PNG = [137, 80, 78, 71, 13, 10, 26, 10];

/** Server-side gate: only a well-formed, small, square PNG is ever stored or served. */
export function validateFaviconPng(bytes: Uint8Array): string | null {
  if (bytes.length < 45 || bytes.length > FAVICON_MAX_BYTES)
    return "The favicon must be a PNG smaller than 64 KB.";
  if (!PNG.every((value, index) => bytes[index] === value) || tag(bytes, 12) !== "IHDR")
    return "The favicon is not a valid PNG image.";
  if (u32(bytes, 8) !== 13) return "The favicon is not a valid PNG image.";
  const width = u32(bytes, 16);
  const height = u32(bytes, 20);
  if (width !== height) return "The favicon must be square.";
  if (width < 16 || width > 256) return "The favicon must be between 16 and 256 pixels.";
  let offset = 8;
  let last = "";
  while (offset + 12 <= bytes.length) {
    last = tag(bytes, offset + 4);
    offset += 12 + u32(bytes, offset);
    if (last === "IEND") break;
  }
  if (last !== "IEND" || offset !== bytes.length) return "The favicon is not a valid PNG image.";
  return null;
}

/** Detects the upload type from its contents and name; anything else is refused. */
export function faviconSourceKind(name: string, bytes: Uint8Array): FaviconSourceKind | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png") && PNG.every((value, index) => bytes[index] === value)) return "png";
  if (
    lower.endsWith(".ico") &&
    bytes[0] === 0 &&
    bytes[1] === 0 &&
    bytes[2] === 1 &&
    bytes[3] === 0
  )
    return "ico";
  if (
    lower.endsWith(".svg") &&
    /<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, 2048)))
  )
    return "svg";
  return null;
}

/** SVG is only ever drawn to a PNG, and active content is refused before that. */
export function unsafeSvg(text: string): boolean {
  return /<script|<foreignObject|<iframe|<embed|<object|\son[a-z]+\s*=|javascript:|<!ENTITY|<\?xml-stylesheet|href\s*=\s*["']\s*(?!#|data:image\/)/i.test(
    text,
  );
}

export function bytesToBase64(bytes: Uint8Array): string {
  let text = "";
  for (const value of bytes) text += String.fromCharCode(value);
  return btoa(text);
}
export function base64ToBytes(value: string): Uint8Array {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) bytes[index] = text.charCodeAt(index);
  return bytes;
}
export const faviconUploadSchema = z.object({
  png: z
    .string()
    .min(1)
    .max(Math.ceil(FAVICON_MAX_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
