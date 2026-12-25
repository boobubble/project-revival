import { supabase } from "@/integrations/supabase/client";
import { subscribePersonalUnread } from "@/lib/chat/personal-notifications";
import { NotificationArrivalTracker, closeNotificationAudio, playNotificationSound, unlockNotificationAudio } from "@/lib/notifications/sound";
import { showNotification } from "@/lib/chat/notifications";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSocialIdentity } from "@/lib/social/identity";
import { alertFaviconUrl } from "@/lib/notifications/favicon-tint";
import { getNotificationState } from "@/lib/notifications/notification.functions";
import {
  NOTIFICATIONS_CHANGED,
  badgeLabel,
  qualifyingUnread,
} from "@/lib/notifications/notification-state";

const setIcon = (href: string) =>
  document
    .querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    .forEach((link) => link.setAttribute("href", href));

/** The single place that turns the tab icon red while the signed-in account has unread items. */
export function NotificationFavicon({ href }: { href: string }) {
  const { id, revision } = useSocialIdentity();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const load = useServerFn(getNotificationState);
  // The "social" prefix means marking read or changing a switch refreshes this at once.
  const query = useQuery({
    queryKey: ["social", id, revision, "notification-state"],
    queryFn: () => load(),
    enabled: !!id,
    retry: false,
    refetchOnWindowFocus: true,
    // Recovery polling covers disconnected realtime; live events normally refresh immediately.
    refetchInterval: 60_000,
  });
  const { refetch } = query;
  const tracker = useRef(new NotificationArrivalTracker());
  useEffect(() => {
    tracker.current.update(id ?? null, undefined);
    closeNotificationAudio();
    return closeNotificationAudio;
  }, [id]);
  useEffect(() => {
    if (!id || !query.data?.preferences["sound_notifications"]) return;
    const unlock = () => { void unlockNotificationAudio(); };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, [id, query.data?.preferences["sound_notifications"]]);
  useEffect(() => {
    if (!tracker.current.update(id ?? null, query.data)) return;
    if (query.data?.preferences["sound_notifications"]) playNotificationSound();
    if (query.data?.preferences["desktop_notifications"] && document.visibilityState !== "visible")
      showNotification("New Yaarzo notification", { body: "You have new messages or community activity.", tag: "yaarzo-unread" });
  }, [id, query.data]);
  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { if (!timer) timer = setTimeout(() => { timer = undefined; void refetch(); }, 150); };
    const stopPersonal = subscribePersonalUnread(id, refresh);
    const channel = supabase.channel(`notifications-${id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "social_notifications", filter: `user_id=eq.${id}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "social_notifications", filter: `user_id=eq.${id}` }, refresh)
      .subscribe();
    return () => { clearTimeout(timer); stopPersonal(); void supabase.removeChannel(channel); };
  }, [id, refetch]);
  useEffect(() => {
    if (!id) return;
    const refresh = () => void refetch();
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
  }, [id, refetch]);
  const label = id ? badgeLabel(qualifyingUnread(query.data)) : null;
  useEffect(() => {
    let alive = true;
    if (!label) setIcon(href);
    else
      void alertFaviconUrl(href, label)
        .then((url) => {
          if (alive) setIcon(url);
        })
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [label, href, path]);
  return null;
}
