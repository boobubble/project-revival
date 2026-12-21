import { useEffect } from "react";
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
    // Stored notifications have no live channel yet, so a visible tab rechecks once a minute.
    refetchInterval: 60_000,
  });
  const { refetch } = query;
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
