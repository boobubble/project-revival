// Profile avatar / cover image storage contract.
// Files live in a public bucket so every surface can render them fast.
export const PROFILE_BUCKET = "profile-assets";
export const PROFILE_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ProfileImageMime = (typeof PROFILE_IMAGE_MIMES)[number];
export type ProfileImageSlot = "avatar" | "cover";
const PROFILE_IMAGE_MAX_BYTES = 3_145_728; // 3 MB

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function profileImagePath(slot: ProfileImageSlot, userId: string, mime: string): string {
  const ext = EXTENSIONS[mime];
  if (!ext) throw new Error("Invalid profile image type");
  const folder = slot === "cover" ? "covers" : "avatars";
  return `${folder}/${userId}.${ext}`;
}

export function validateProfileImage(type: string, size: number): string | null {
  if (!(PROFILE_IMAGE_MIMES as readonly string[]).includes(type))
    return "Choose a PNG, JPEG or WebP image.";
  if (!Number.isInteger(size) || size < 1 || size > PROFILE_IMAGE_MAX_BYTES)
    return "Images must be between 1 byte and 3 MB.";
  return null;
}

/** Build the public storage URL for a bucket-relative profile image path. */
export function profileImagePublicUrl(path: string): string {
  const base =
    import.meta.env["VITE_SUPABASE_URL"] || "https://eryvhdthinvdhsbmvwyj.supabase.co";
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${PROFILE_BUCKET}/${path}`;
}

/**
 * Normalize a stored profile image value into a renderable URL.
 * New uploads store the public object URL directly; older rows may hold a plain
 * path or an external URL. All three are handled so every surface renders.
 */
export function profileImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  return profileImagePublicUrl(value);
}
