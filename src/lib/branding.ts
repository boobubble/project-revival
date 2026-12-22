import { z } from "zod";
import { signatureMatches } from "./chat/attachments";

// Built-in logo. It is a file in public/ because yaarzo.com is served outside Lovable hosting,
// where Lovable asset addresses do not exist.
export const DEFAULT_BRAND = { name: "Yaarzo", logoUrl: "/yaarzo-logo.png" };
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

// Saved logo: one object in private storage plus an on/off setting; visitors read it through /api/public/logo.
export const LOGO_CONFIG_KEY = "yaarzo_logo_custom";
export const LOGO_BUCKET = "chat-attachments";
export const LOGO_OBJECT = "branding/logo";
export type LogoState = { custom: boolean; version: number };
export const defaultLogo: LogoState = { custom: false, version: 0 };

/** The version changes on every save, so browsers fetch the new logo instead of a cached one. */
export function logoHref(state: LogoState | null | undefined): string {
  return state?.custom ? `/api/public/logo?v=${state.version}` : DEFAULT_BRAND.logoUrl;
}

/** The image type is always decided from the bytes, never from what the browser claims. */
export function logoMime(bytes: Uint8Array): (typeof LOGO_MIMES)[number] | null {
  return LOGO_MIMES.find((mime) => signatureMatches(bytes, mime)) ?? null;
}

export const logoUploadSchema = z.object({
  image: z
    .string()
    .min(1)
    .max(Math.ceil(LOGO_MAX_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
