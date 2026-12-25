import { notificationCategories, type NotificationState } from "./notification-state";

/** Baseline existing unread items without announcing history or another account's notifications. */
export class NotificationArrivalTracker {
  private account: string | null = null;
  private previous: NotificationState["counts"] | null = null;
  update(account: string | null, state: NotificationState | undefined): boolean {
    if (!account || this.account !== account) { this.account = account; this.previous = null; }
    if (!account || !state) return false;
    const previous = this.previous;
    this.previous = { ...state.counts };
    return !!previous && notificationCategories.some((key) =>
      (state.preferences[key] ?? true) && state.counts[key] > previous[key]);
  }
}
let audio: AudioContext | null = null;
let lastPlayed = 0;
export async function unlockNotificationAudio(): Promise<boolean> {
  if (typeof window === "undefined" || !("AudioContext" in window)) return false;
  try { audio ??= new AudioContext(); await audio.resume(); return audio.state === "running"; }
  catch { return false; }
}
/** Code-generated, short quiet chime; never plays before a browser-approved user gesture. */
export function playNotificationSound(): boolean {
  if (!audio || audio.state !== "running" || Date.now() - lastPlayed < 1000) return false;
  lastPlayed = Date.now();
  const oscillator = audio.createOscillator(), gain = audio.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(660, audio.currentTime);
  oscillator.frequency.setValueAtTime(880, audio.currentTime + 0.1);
  gain.gain.setValueAtTime(0, audio.currentTime);
  gain.gain.linearRampToValueAtTime(0.08, audio.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
  oscillator.connect(gain); gain.connect(audio.destination);
  oscillator.start(); oscillator.stop(audio.currentTime + 0.27);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  return true;
}
export function closeNotificationAudio() {
  const current = audio; audio = null; lastPlayed = 0;
  if (current) void current.close().catch(() => undefined);
}
