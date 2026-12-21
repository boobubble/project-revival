// Client-safe: turns database error codes from the V5 chat functions into plain messages.
/** Shown whenever a guest or signed-out visitor attempts an account-only action. */
export const GUEST_RESTRICTED = "Create an account or log in to use this feature.";
const messages: Record<string, string> = {
  guest_access_disabled: "Guest access is turned off right now.",
  invalid_nickname: "Nicknames are 2–24 letters, numbers, spaces or underscores.",
  nickname_taken: "That nickname is already in use.",
  guest_session_invalid: "Your guest session has ended. Please join again.",
  rate_limited: "You're going a bit fast. Wait a moment and try again.",
  forbidden: "You don't have access to that.",
  restricted: "You're restricted from doing that here.",
  muted: "You're muted in this room.",
  room_not_found: "That room no longer exists.",
  owner_must_transfer: "Room owners must hand over the room before leaving.",
  empty_message: "Type a message first.",
  message_too_long: "Messages can be up to 2000 characters.",
  you_blocked: "You've blocked this person. Unblock them to message.",
  unavailable: "This person isn't available for messages.",
  dms_closed: "This person isn't accepting direct messages.",
  dms_closed_by_you: "Your settings don't allow new direct messages.",
  user_not_found: "That person couldn't be found.",
  message_not_found: "That message is no longer available.",
  not_signed_in: "Sign in or join as a guest first.",
  already_reported: "You already reported this message.",
  invalid_target: "That action isn't possible here.",
  invalid_password: "Room passwords must have at least four characters.",
  invalid_reply: "That message cannot be replied to here.",
  editing_disabled: "Message editing is disabled.",
  edit_window_passed: "The time allowed to edit that message has passed.",
  target_protected: "You cannot moderate that person.",
  cannot_moderate_self: "You cannot moderate yourself.",
  option_disabled: "That setting is disabled by the administrators.",
  guests_cannot: GUEST_RESTRICTED,
  guests_cannot_attach: GUEST_RESTRICTED,
  attachment_storage_unavailable:
    "File attachments are unavailable until private storage is configured.",
  invalid_attachment: "Choose a valid file up to 50 MB.",
  invalid_attachment_path: "That file cannot be attached.",
  attachment_not_uploaded: "Upload the file again before sending.",
  attachment_already_used: "That file is already attached to a message.",
  too_many_attachments: "Attach up to four files per message.",
};

export function chatErrorMessage(raw: string | undefined | null): string {
  const text = raw ?? "";
  const code = Object.keys(messages).find((k) => new RegExp(`\\b${k}\\b`).test(text));
  return (code ? messages[code] : null) ?? "Something went wrong. Please try again.";
}

export function chatErrorCode(raw: string | undefined | null): string {
  const text = raw ?? "";
  return Object.keys(messages).find((k) => new RegExp(`\\b${k}\\b`).test(text)) ?? "unknown";
}
