import { createClient } from "@supabase/supabase-js";
import { resolveDeployment } from "@/lib/system/deployment";
import { passwordlessRegistrationSchema } from "./identity";
import { usernameAvailability } from "./identity.server";
import { PROFILE_BUCKET, profileImagePath, profileImagePublicUrl, validateProfileImage } from "@/lib/chat/profile-assets";
import { signatureMatches } from "@/lib/chat/attachments";

const STAGING_BUCKET = "chat-attachments";

/** HMAC binds a private staged object to the verified email; metadata alone is never trusted. */
export async function avatarProof(email: string, path: string): Promise<string> {
  const secret = process.env["YAARZO_SUPABASE_SERVICE_ROLE_KEY"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Account image service is unavailable.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`yaarzo-signup-avatar:v1:${email.trim().toLowerCase()}:${path}`));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function publicAuthClient() {
  const config = resolveDeployment({ mode: process.env["VITE_YAARZO_INSTALLATION_MODE"], url: process.env["VITE_YAARZO_CUSTOMER_SUPABASE_URL"], publishableKey: process.env["VITE_YAARZO_CUSTOMER_PUBLISHABLE_KEY"] });
  if (!config.configured) throw new Error("Account service is unavailable.");
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === `Bearer ${config.publishableKey}` && config.publishableKey.startsWith("sb_")) headers.delete("Authorization");
      headers.set("apikey", config.publishableKey);
      return fetch(url, { ...init, headers });
    } },
  });
}

export async function beginPasswordlessSignup(form: FormData, origin: string) {
  const parsed = passwordlessRegistrationSchema.safeParse({ username: form.get("username"), email: form.get("email"), ...(form.get("gender") ? { gender: form.get("gender") } : {}) });
  if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Check your account details." };
  const available = await usernameAvailability(parsed.data.username);
  if (!available.available) return { ok: false as const, message: "This username is unavailable. Choose another." };
  const file = form.get("file");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let pending: { signup_avatar_path: string; signup_avatar_proof: string } | undefined;
  if (file instanceof File && file.size) {
    const invalid = validateProfileImage(file.type, file.size);
    if (invalid) return { ok: false as const, message: invalid };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!signatureMatches(bytes, file.type)) return { ok: false as const, message: "The picture does not match its image format." };
    const path = `signup-avatars/${crypto.randomUUID()}/${file.type === "image/png" ? "picture.png" : file.type === "image/webp" ? "picture.webp" : "picture.jpg"}`;
    // This bucket stays private. No URL, receipt or object path is returned to an anonymous caller.
    const storage = await supabaseAdmin.storage.getBucket(STAGING_BUCKET);
    if (storage.error || !storage.data || storage.data.public) return { ok: false as const, message: "Private signup picture storage is unavailable. Please retry." };
    const proof = await avatarProof(parsed.data.email, path);
    const staged = await supabaseAdmin.storage.from(STAGING_BUCKET).upload(path, bytes, { contentType: file.type, upsert: false });
    if (staged.error) return { ok: false as const, message: "Your picture could not be saved. Please retry." };
    pending = { signup_avatar_path: path, signup_avatar_proof: proof };
  }
  const { error } = await publicAuthClient().auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: true, emailRedirectTo: origin, data: {
      username: parsed.data.username, display_name: parsed.data.username,
      ...(parsed.data.gender ? { gender: parsed.data.gender } : {}), ...pending,
    } },
  });
  if (error && pending) await supabaseAdmin.storage.from(STAGING_BUCKET).remove([pending.signup_avatar_path]);
  if (error) return { ok: false as const, message: error.message === "Database error saving new user" ? "This username may have just been taken. Check availability and retry." : "The verification email could not be sent. Please retry later." };
  return { ok: true as const, message: "Check your email. Open the secure Yaarzo link to verify and sign in, or enter the email code here if your email includes one. Existing accounts keep their current profile." };
}

/** Called only with an ID established by the app's verified bearer identity. */
export async function finishSignupAvatar(userId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  const user = data.user;
  if (error || !user?.email || !user.email_confirmed_at) return;
  const path: unknown = user.user_metadata["signup_avatar_path"];
  const proof: unknown = user.user_metadata["signup_avatar_proof"];
  if (typeof path !== "string" || !/^signup-avatars\/[0-9a-f-]{36}\/picture\.(png|jpg|webp)$/.test(path) || typeof proof !== "string") return;
  const expected = await avatarProof(user.email, path);
  if (proof.length !== expected.length || [...proof].reduce((n, c, i) => n | (c.charCodeAt(0) ^ expected.charCodeAt(i)), 0) !== 0) return;
  const source = await supabaseAdmin.storage.from(STAGING_BUCKET).download(path);
  if (source.error || !source.data) throw new Error("Your account is verified, but the profile picture could not be loaded. Try again in profile settings.");
  const mime = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  if (validateProfileImage(mime, source.data.size)) return;
  const bytes = new Uint8Array(await source.data.arrayBuffer());
  if (!signatureMatches(bytes, mime)) return;
  const target = profileImagePath("avatar", userId, mime);
  const upload = await supabaseAdmin.storage.from(PROFILE_BUCKET).upload(target, bytes, { contentType: mime, upsert: true });
  if (upload.error) throw new Error("Your account is verified, but the profile picture could not be completed. Retry from profile settings.");
  const save = await supabaseAdmin.from("profiles").update({ avatar_url: profileImagePublicUrl(target) }).eq("id", userId);
  if (save.error) throw new Error("Your account is verified, but the profile picture could not be completed. Retry from profile settings.");
  const cleared = await supabaseAdmin.auth.admin.updateUserById(userId, { user_metadata: { signup_avatar_path: null, signup_avatar_proof: null } });
  if (cleared.error) throw new Error("Your picture is saved, but account setup could not finish. Please retry.");
  await supabaseAdmin.storage.from(STAGING_BUCKET).remove([path]);
}
