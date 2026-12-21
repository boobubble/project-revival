import { ATTACHMENT_BUCKET, ownsAttachmentPath } from "./attachments";
import { supabaseAdmin, rpc, type Actor } from "./chat.server";

export async function attachmentStorageReady(): Promise<boolean> {
  const { data, error } = await supabaseAdmin.storage.getBucket(ATTACHMENT_BUCKET);
  // Refuse a public bucket: the application must never promise private access on public storage.
  return !error && !!data && data.public === false;
}

export async function canReadAttachment(actor: Actor, path: string): Promise<boolean> {
  if (actor.kind === "none") return false;
  const result = await rpc<boolean>("chat_can_view_attachment", {
    _storage_path: path,
    _user_id: actor.userId,
    _guest_id: actor.guestId,
  });
  return result.ok && result.data === true;
}

export async function removeUnassociatedUpload(actor: Actor, path: string): Promise<boolean> {
  if (actor.kind !== "user" || !ownsAttachmentPath(path, actor.userId)) return false;
  // A separate metadata check and Storage delete race with message association.
  // Keep orphan bytes rather than deleting a possibly sent image. Atomic cleanup
  // requires separately authorized shared infrastructure, not a local mutex.
  return false;
}
