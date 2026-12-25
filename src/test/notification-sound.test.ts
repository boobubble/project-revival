import { beforeEach, expect, it, vi } from "vitest";
import { NotificationArrivalTracker, closeNotificationAudio, playNotificationSound, unlockNotificationAudio } from "@/lib/notifications/sound";
import { emptyCounts } from "@/lib/notifications/notification-state";
const state = (messages: number, preferences = {}) => ({ counts: { ...emptyCounts(), messages }, preferences });
beforeEach(() => { closeNotificationAudio(); vi.unstubAllGlobals(); });
it("never announces existing unread history on initial load", () => { const t = new NotificationArrivalTracker(); expect(t.update("a", state(5))).toBe(false); });
it("announces an incoming count only once", () => { const t = new NotificationArrivalTracker(); t.update("a", state(0)); expect(t.update("a", state(1))).toBe(true); expect(t.update("a", state(1))).toBe(false); expect(t.update("a", state(0))).toBe(false); });
it("respects switched-off message notifications", () => { const t = new NotificationArrivalTracker(); t.update("a", state(0)); expect(t.update("a", state(2, { messages: false }))).toBe(false); });
it("does not replay another account's unread messages on logout or account change", () => { const t = new NotificationArrivalTracker(); t.update("a", state(3)); expect(t.update("b", state(9))).toBe(false); expect(t.update(null, state(10))).toBe(false); expect(t.update("a", state(3))).toBe(false); });
it("does not play before browser audio is unlocked", () => expect(playNotificationSound()).toBe(false));
it("reports unsupported audio without throwing", async () => { vi.stubGlobal("AudioContext", undefined); expect(await unlockNotificationAudio()).toBe(false); });
it("plays a bounded chime after a user gesture and throttles a burst", async () => {
  const start = vi.fn(), stop = vi.fn(), resume = vi.fn().mockResolvedValue(undefined);
  const gain = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  const oscillator = { frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn(), start, stop, onended: null };
  class Audio { state = "running"; currentTime = 0; destination = {}; resume = resume; close = vi.fn().mockResolvedValue(undefined); createOscillator() { return oscillator; } createGain() { return gain; } }
  vi.stubGlobal("AudioContext", Audio);
  expect(await unlockNotificationAudio()).toBe(true); expect(playNotificationSound()).toBe(true); expect(playNotificationSound()).toBe(false);
  expect(start).toHaveBeenCalledOnce(); expect(stop).toHaveBeenCalledWith(0.27); expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.08, 0.015);
});
