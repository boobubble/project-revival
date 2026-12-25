import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail, supabaseAdmin, type Result } from "./chat.server";
import {
  PROFILE_BUCKET,
  profileImagePublicUrl,
  profileImagePath,
  validateProfileImage,
  type ProfileImageSlot,
} from "./profile-assets";

/**
 * Uploads a profile avatar or cover image to the shared public bucket and stores
 * its public URL on the caller's own profile row. Users can only ever write to
 * their own paths; URLs are read publicly by every other surface.
 */
export const uploadProfileImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Choose a file to upload");
    return input;
  })
  .handler(
    async ({
      context,
      data,
    }): Promise<Result<{ url: string; slot: ProfileImageSlot }>> => {
      const file = data.get("file");
      if (!(file instanceof File)) return fail("Choose a file to upload.");
      const slot = data.get("slot");
      if (slot !== "avatar" && slot !== "cover")
        return fail("Choose which image to upload.");
      const invalid = validateProfileImage(file.type, file.size);
      if (invalid) return fail(invalid);

      // Public URL must be resolvable by the browser, so confirm the bucket is live.
      const bucket = await supabaseAdmin.storage.getBucket(PROFILE_BUCKET);
      if (bucket.error || !bucket.data)
        return fail("Profile image storage is not available yet. Please retry.");

      const path = profileImagePath(slot, context.userId, file.type);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { error: up } = await supabaseAdmin.storage
        .from(PROFILE_BUCKET)
        .upload(path, bytes, { contentType: file.type, upsert: true });
      if (up) return fail("Image upload failed. Please try again.");

      // Store the full public URL so every existing renderer (chat rows, feed,
      // leaderboards) can display it without any code change.
      const url = profileImagePublicUrl(path);
      const column = slot === "cover" ? "cover_url" : "avatar_url";
      const { error: save } = await supabaseAdmin
        .from("profiles")
        .update({ [column]: url } as never)
        .eq("id", context.userId);
      if (save) return fail("The image was saved, but your profile could not be updated.");

      return { ok: true, data: { url, slot } };
    },
  );

/** Removes the avatar or cover image from the caller's profile. */
export const clearProfileImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        slot: z.enum(["avatar", "cover"]),
        currentPath: z.string().max(500).nullable(),
      })
      .parse(input),
  )
  .handler(
    async ({
      context,
      data,
    }): Promise<Result<{ slot: ProfileImageSlot }>> => {
      const column = data.slot === "cover" ? "cover_url" : "avatar_url";
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ [column]: null } as never)
        .eq("id", context.userId);
      if (error) return fail("Your profile could not be updated. Please try again.");

      // Best-effort: only remove the exact file this user owns. The stored value
      // is a full public object URL; slice out the bucket-relative path.
      if (data.currentPath) {
        const marker = `/${PROFILE_BUCKET}/`;
        const at = data.currentPath.indexOf(marker);
        if (at !== -1) {
          const path = data.currentPath.slice(at + marker.length);
          const ownsPath = ["image/png", "image/jpeg", "image/webp"].some((mime) => path === profileImagePath(data.slot, context.userId, mime));
          if (!ownsPath) return { ok: true, data: { slot: data.slot } };
          const removed = await supabaseAdmin.storage
            .from(PROFILE_BUCKET)
            .remove([path]);
          if (removed.error) console.warn("[profile-image] cleanup failed", removed.error.message);
        }
      }
      return { ok: true, data: { slot: data.slot } };
    },
  );

/** Reads the caller's stored avatar/cover paths (bucket-relative, or null). */
export const getMyProfileImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<Result<{ avatar: string | null; cover: string | null }>> => {
      const { data, error } = await (
        supabaseAdmin
          .from("profiles")
          .select("avatar_url, cover_url")
          .eq("id", context.userId)
          .maybeSingle()
      ) as unknown as {
        data: { avatar_url: string | null; cover_url: string | null } | null;
        error: { message: string } | null;
      };
      if (error) return fail("Your profile images could not be loaded. Please retry.");
      return {
        ok: true,
        data: { avatar: data?.avatar_url ?? null, cover: data?.cover_url ?? null },
      };
    },
  );

