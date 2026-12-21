import { z } from "zod";

export const mediaSessionSchema = z.object({
  sessionId: z.string().uuid(),
  revision: z.number().int().nonnegative(),
  state: z.enum(["scheduled", "open", "ended"]),
  transport: z.enum(["audio", "video"]),
  canPublish: z.boolean(),
  expiresAt: z.iso.datetime(),
});
export type MediaSession = z.infer<typeof mediaSessionSchema>;
export type ProviderResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "unavailable" | "denied" | "expired" | "disconnected"; message: string };
export interface LiveConnection {
  readonly sessionId: string;
  setMicrophone(enabled: boolean): Promise<ProviderResult<null>>;
  setCamera(enabled: boolean): Promise<ProviderResult<null>>;
  reconnect(signal: AbortSignal): Promise<ProviderResult<null>>;
  disconnect(): Promise<void>;
}
export interface LiveMediaAdapter {
  connect(session: MediaSession, signal: AbortSignal): Promise<ProviderResult<LiveConnection>>;
}
// No mock connection, locally minted ticket, or client-issued XP reward is permitted.
export const unavailableLiveMedia: LiveMediaAdapter = {
  async connect() {
    return {
      ok: false,
      code: "unavailable",
      message: "No authorized live media provider is connected.",
    };
  },
};
