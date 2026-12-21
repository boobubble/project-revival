import { signatureMatches } from "./chat/attachments";
import glossyLogo from "@/assets/yaarzo-glossy-logo.png.asset.json";

// Shared default; local administrator previews never replace this configuration.
export const DEFAULT_BRAND = { name: "Yaarzo", logoUrl: glossyLogo.url };
export const LOGO_MAX_BYTES = 2_097_152;
export const LOGO_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export function validateLogo(type: string, size: number, bytes: Uint8Array): string | null {
  if (!LOGO_MIMES.some((mime) => mime === type)) return "Choose a PNG, JPEG or WebP logo.";
  if (!Number.isInteger(size) || size < 1 || size > LOGO_MAX_BYTES)
    return "Choose a logo smaller than 2 MiB.";
  if (!signatureMatches(bytes, type))
    return "This file's contents do not match its image type.";
  return null;
}
