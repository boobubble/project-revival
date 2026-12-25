import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emptyCounts } from "@/lib/notifications/notification-state";
const m = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), play: vi.fn(), unlock: vi.fn(), permission: vi.fn(), id: "member" as string | null }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: m.id, revision: 1 }) }));
vi.mock("@/lib/notifications/notification.functions", () => ({ getNotificationState: m.load, saveNotificationPreferences: m.save }));
vi.mock("@/lib/notifications/sound", () => ({ playNotificationSound: m.play, unlockNotificationAudio: m.unlock }));
vi.mock("@/lib/chat/notifications", () => ({ requestNotificationPermission: m.permission }));
import { NotificationSettings } from "@/components/notifications/notification-settings";
function mount() { return render(<QueryClientProvider client={new QueryClient()}><NotificationSettings /></QueryClientProvider>); }
beforeEach(() => { vi.clearAllMocks(); m.id = "member"; m.load.mockResolvedValue({ counts: emptyCounts(), preferences: {} }); m.save.mockResolvedValue({ saved: true }); m.play.mockReturnValue(true); m.unlock.mockResolvedValue(true); m.permission.mockResolvedValue(false); });
afterEach(cleanup);
it("keeps sound off until a deliberate opt-in and saves the existing desktop choice", async () => {
  mount(); const sound = await screen.findByRole("switch", { name: "Notification sounds" });
  await waitFor(() => expect(sound).toBeEnabled()); expect(sound).toHaveAttribute("aria-checked", "false");
  fireEvent.click(sound); await waitFor(() => expect(m.save).toHaveBeenCalledWith({ data: { key: "sound_notifications", value: true } }));
  expect(m.unlock).toHaveBeenCalled(); expect(await screen.findByRole("status")).toHaveTextContent("saved");
});
it("does not save desktop notifications when browser permission is denied", async () => {
  mount(); const desktop = await screen.findByRole("switch", { name: "Desktop notifications" }); await waitFor(() => expect(desktop).toBeEnabled());
  fireEvent.click(desktop); expect(await screen.findByRole("status")).toHaveTextContent("blocked or unavailable"); expect(m.save).not.toHaveBeenCalled();
});
it("test sound is a deliberate action, not a sound on mount", async () => {
  mount(); expect(m.play).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: "Test notification sound" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Test sound played."); expect(m.play).toHaveBeenCalledOnce();
});
it("does not render another account's controls after sign-out", () => { m.id = null; mount(); expect(screen.queryByRole("switch")).toBeNull(); });
