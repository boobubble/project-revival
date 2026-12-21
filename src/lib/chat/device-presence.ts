// Per-device presence (leases) is part of gateway chat delivery. It stays off unless two
// independent switches are on: the application's verified gateway chat activation, and the
// database owner's `chat_device_settings.enabled`. Either one off keeps the original
// presence list and writes no lease.

export type PresenceRow = {
  presence_key: string;
  user_id: string | null;
  display_name: string;
  avatar_url: string | null;
  gender: string | null;
  status: string;
  is_guest: boolean;
};

type RuntimeWebsocket = { enabled: boolean; chatEnabled?: boolean | null } | null | undefined;

/** Application-side switch. Never true by default; a saved runtime setting wins over the build flag. */
export function devicePresenceRequested(
  websocket: RuntimeWebsocket,
  buildFlag: string | undefined,
): boolean {
  if (websocket) return websocket.enabled === true && websocket.chatEnabled === true;
  return buildFlag === "true";
}

/**
 * Combine the original presence list with the per-device list.
 * `scoped` is null when device presence was not requested or the database refused it
 * (function absent, switch off, any error): the original list is returned unchanged.
 */
export function mergeDevicePresence(
  original: PresenceRow[],
  scoped: PresenceRow[] | null,
): PresenceRow[] {
  if (scoped === null) return original;
  return [...original.filter((p) => p.is_guest), ...scoped];
}
