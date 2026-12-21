import {
  FAVICON_BUCKET,
  FAVICON_CONFIG_KEY,
  FAVICON_OBJECT,
  defaultFavicon,
  validateFaviconPng,
  type FaviconState,
} from "./favicon";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** Fails closed to the built-in icon when settings cannot be read. */
export async function readFaviconState(): Promise<FaviconState> {
  try {
    const db = await admin();
    const { data, error } = await db
      .from("social_configuration")
      .select("value,updated_at")
      .eq("key", FAVICON_CONFIG_KEY)
      .maybeSingle();
    if (error || data?.value !== true) return defaultFavicon;
    return { custom: true, version: Date.parse(data.updated_at) || 1 };
  } catch {
    return defaultFavicon;
  }
}

async function setFlag(value: boolean, userId: string): Promise<FaviconState> {
  const db = await admin();
  const saved = await db
    .from("social_configuration")
    .upsert(
      { key: FAVICON_CONFIG_KEY, value, updated_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "key" },
    )
    .select("updated_at")
    .single();
  if (saved.error) throw new Error("The favicon setting could not be saved. Please retry.");
  return value
    ? { custom: true, version: Date.parse(saved.data.updated_at) || Date.now() }
    : defaultFavicon;
}

/** Callers must have verified the platform administrator first. */
export async function saveFavicon(bytes: Uint8Array, userId: string): Promise<FaviconState> {
  const problem = validateFaviconPng(bytes);
  if (problem) throw new Error(problem);
  const db = await admin();
  const uploaded = await db.storage
    .from(FAVICON_BUCKET)
    .upload(FAVICON_OBJECT, bytes, { contentType: "image/png", upsert: true, cacheControl: "0" });
  if (uploaded.error) {
    console.error("[favicon] upload failed", uploaded.error.message);
    throw new Error("The favicon could not be saved. Please retry.");
  }
  return setFlag(true, userId);
}

export async function resetFavicon(userId: string): Promise<FaviconState> {
  const state = await setFlag(false, userId);
  const db = await admin();
  const removed = await db.storage.from(FAVICON_BUCKET).remove([FAVICON_OBJECT]);
  if (removed.error) console.error("[favicon] remove failed", removed.error.message);
  return state;
}

/** Bytes are validated again on the way out, so only a PNG can ever be served. */
export async function loadFaviconBytes(): Promise<Uint8Array | null> {
  try {
    const db = await admin();
    const file = await db.storage.from(FAVICON_BUCKET).download(FAVICON_OBJECT);
    if (file.error || !file.data) return null;
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    return validateFaviconPng(bytes) ? null : bytes;
  } catch {
    return null;
  }
}
