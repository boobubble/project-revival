import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSocialIdentity } from "@/lib/social/identity";
import { getNotificationState, saveNotificationPreferences } from "@/lib/notifications/notification.functions";
import { NOTIFICATIONS_CHANGED } from "@/lib/notifications/notification-state";
import { playNotificationSound, unlockNotificationAudio } from "@/lib/notifications/sound";
import { requestNotificationPermission } from "@/lib/chat/notifications";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export function NotificationSettings() {
  const { id, revision } = useSocialIdentity();
  const load = useServerFn(getNotificationState), save = useServerFn(saveNotificationPreferences);
  const client = useQueryClient();
  const account = useRef(id); account.current = id;
  const [note, setNote] = useState<string | null>(null);
  const query = useQuery({ queryKey: ["social", id, revision, "notification-state"], queryFn: () => load(), enabled: !!id, retry: false });
  const mutation = useMutation({ mutationFn: (input: Parameters<typeof save>[0]) => save(input), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: ["social"] });
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    setNote("Notification preferences saved.");
  } });
  if (!id) return null;
  const sound = query.data?.preferences["sound_notifications"] ?? false;
  const desktop = query.data?.preferences["desktop_notifications"] ?? false;
  const change = async (key: "sound" | "desktop", value: boolean) => {
    const owner = id;
    setNote(null);
    if (key === "sound" && value) await unlockNotificationAudio();
    if (key === "desktop" && value && !(await requestNotificationPermission())) {
      setNote("Desktop notifications are blocked or unavailable in this browser. Your setting was not changed."); return;
    }
    if (!owner || account.current !== owner) return;
    try { await mutation.mutateAsync({ data: { sound: key === "sound" ? value : sound, desktop: key === "desktop" ? value : desktop } }); }
    catch { setNote("Notification preferences could not be saved. Please retry."); }
  };
  return <section aria-label="Sound and desktop notifications" className="space-y-3 border-t border-border pt-4">
    <h3 className="text-sm font-semibold">Sound & desktop notifications</h3>
    <div className="flex items-center justify-between gap-3"><Label htmlFor="notification-sound">Notification sounds</Label>
      <Switch id="notification-sound" checked={sound} disabled={!query.data || mutation.isPending} onCheckedChange={(v) => { void change("sound", v); }} /></div>
    <div className="flex items-center justify-between gap-3"><Label htmlFor="notification-desktop">Desktop notifications</Label>
      <Switch id="notification-desktop" checked={desktop} disabled={!query.data || mutation.isPending} onCheckedChange={(v) => { void change("desktop", v); }} /></div>
    <Button type="button" variant="outline" size="sm" onClick={async () => { const ready = await unlockNotificationAudio(); setNote(ready && playNotificationSound() ? "Test sound played." : "Sound is unavailable. Check browser sound permissions and try again."); }}>Test notification sound</Button>
    <p className="text-xs text-muted-foreground">Changes save automatically for your account. Sounds require a click in this tab and respect your notification categories.</p>
    {query.isError ? <p role="alert" className="text-xs text-alert">Notification settings could not be loaded. <Button type="button" variant="link" size="sm" onClick={() => { void query.refetch(); }}>Retry</Button></p> : null}
    {note ? <p role="status" className="text-xs text-muted-foreground">{note}</p> : null}
  </section>;
}
