import {
  LOGO_BUCKET,
  LOGO_CONFIG_KEY,
  LOGO_MAX_BYTES,
  LOGO_OBJECT,
  defaultLogo,
  logoMime,
  validateLogo,
  type LogoState,
} from "./branding";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** Fails closed to the built-in logo when settings cannot be read. */
export async function readLogoState(): Promise<LogoState> {
  try {
    const db = await admin();
    const { data, error } = await db
      .from("social_configuration")
      .select("value,updated_at")
      .eq("key", LOGO_CONFIG_KEY)
      .maybeSingle();
    if (error || data?.value !== true) return defaultLogo;
    return { custom: true, version: Date.parse(data.updated_at) || 1 };
  } catch {
    return defaultLogo;
  }
}

async function setFlag(value: boolean, userId: string): Promise<LogoState> {
  const db = await admin();
  const saved = await db
    .from("social_configuration")
    .upsert(
      { key: LOGO_CONFIG_KEY, value, updated_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    )
    .select("updated_at")
    .single();
  if (saved.error) throw new Error("The logo setting could not be saved. Please retry.");
  return value
    ? { custom: true, version: Date.parse(saved.data.updated_at) || Date.now() }
    : defaultLogo;
}

/** Callers must have verified the platform administrator first. */
export async function saveLogo(bytes: Uint8Array, userId: string): Promise<LogoState> {
  const type = logoMime(bytes);
  if (!type) throw new Error("Choose a PNG, JPEG or WebP logo.");
  const problem = validateLogo(type, bytes.length, bytes);
  if (problem) throw new Error(problem);
  const db = await admin();
  const uploaded = await db.storage
    .from(LOGO_BUCKET)
    .upload(LOGO_OBJECT, bytes, { contentType: type, upsert: true, cacheControl: "0" });
  if (uploaded.error) {
    console.error("[logo] upload failed", uploaded.error.message);
    throw new Error("The logo could not be saved. Please retry.");
  }
  return setFlag(true, userId);
}

export async function resetLogo(userId: string): Promise<LogoState> {
  const state = await setFlag(false, userId);
  const db = await admin();
  const removed = await db.storage.from(LOGO_BUCKET).remove([LOGO_OBJECT]);
  if (removed.error) console.error("[logo] remove failed", removed.error.message);
  return state;
}

/** Bytes are checked again on the way out, so only a PNG, JPEG or WebP can ever be served. */
export async function loadLogo(): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    const db = await admin();
    const file = await db.storage.from(LOGO_BUCKET).download(LOGO_OBJECT);
    if (file.error || !file.data) return null;
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const type = logoMime(bytes);
    return type && bytes.length <= LOGO_MAX_BYTES ? { bytes, type } : null;
  } catch {
    return null;
  }
}
