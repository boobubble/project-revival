import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ id: null as string | null, revision: 1, load: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useRouterState: () => "/" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: mock.id, revision: mock.revision }),
}));
vi.mock("@/lib/notifications/notification.functions", () => ({ getNotificationState: mock.load }));
vi.mock("@/lib/notifications/favicon-tint", () => ({
  alertFaviconUrl: (href: string, label: string) => Promise.resolve(`red:${href}#${label}`),
}));
vi.mock("@/lib/chat/personal-notifications", () => ({ subscribePersonalUnread: () => () => undefined }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { channel: () => { const channel = { on: () => channel, subscribe: () => channel }; return channel; }, removeChannel: vi.fn() } }));
import { NotificationFavicon } from "@/components/notifications/notification-favicon";
import {
  NOTIFICATIONS_CHANGED,
  alertPixel,
  badgeLabel,
  categoryForLink,
  countByCategory,
  emptyCounts,
  qualifyingUnread,
} from "@/lib/notifications/notification-state";

const state = (counts: Partial<ReturnType<typeof emptyCounts>>, preferences = {}) => ({
  counts: { ...emptyCounts(), ...counts },
  preferences,
});
const icon = () => document.querySelector('link[rel="icon"]')?.getAttribute("href");
function mount() {
  const client = new QueryClient();
  const ui = () => (
    <QueryClientProvider client={client}>
      <NotificationFavicon href="/favicon.png" />
    </QueryClientProvider>
  );
  const view = render(ui());
  return { client, rerender: () => view.rerender(ui()) };
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.id = "user-a";
  mock.revision = 1;
  document.head.innerHTML = '<link rel="icon" href="/favicon.png">';
});
afterEach(cleanup);

describe("notification rules", () => {
  it("sorts stored notifications into the existing categories and counts each once", () => {
    expect(categoryForLink("/social/friend-requests")).toBe("friend_requests");
    expect(categoryForLink("/social/feed?entry=1")).toBe("feed");
    expect(categoryForLink("/social/competitions?entry=1")).toBe("competitions");
    expect(categoryForLink("/social/notifications")).toBe("announcements");
    expect(categoryForLink(null)).toBe("other");
    const row = { id: "1", link: "/social/feed?entry=1" };
    expect(countByCategory([row, row, { id: "2", link: "/social/friend-requests" }])).toEqual(
      state({ feed: 1, friend_requests: 1 }).counts,
    );
  });
  it("ignores a switched-off category and keeps counting the others", () => {
    expect(qualifyingUnread(state({}))).toBe(0);
    expect(qualifyingUnread(state({ feed: 2 }))).toBe(2);
    expect(qualifyingUnread(state({ feed: 2 }, { feed: false }))).toBe(0);
    expect(qualifyingUnread(state({ feed: 2, messages: 1 }, { feed: false }))).toBe(1);
    expect(qualifyingUnread(null)).toBe(0);
  });
  it("turns coloured pixels red and leaves white ones alone", () => {
    const [r, g, b] = alertPixel(34, 211, 238);
    expect(r).toBeGreaterThan(200);
    expect(g).toBe(b);
    expect(g).toBeLessThan(120);
    expect(alertPixel(255, 255, 255)).toEqual([255, 255, 255]);
  });
});

describe("tab icon", () => {
  it("labels the badge with the real count and 99+ above 99", () => {
    expect([0, 1, 2, 3, 9, 10, 99, 100].map(badgeLabel)).toEqual([
      null,
      "1",
      "2",
      "3",
      "9",
      "10",
      "99",
      "99+",
    ]);
  });
  it("shows only the count from switched-on categories and updates when it changes", async () => {
    mock.load.mockResolvedValue(state({ feed: 7, messages: 3 }, { feed: false }));
    mount();
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#3"));
    mock.load.mockResolvedValue(state({ feed: 7, messages: 120 }, { feed: false }));
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#99+"));
  });
  it("stays normal with nothing unread and for a switched-off category", async () => {
    mock.load.mockResolvedValue(state({ feed: 3 }, { feed: false }));
    mount();
    await waitFor(() => expect(mock.load).toHaveBeenCalled());
    expect(icon()).toBe("/favicon.png");
  });
  it("turns red on an unread item, stays red while another remains, then returns to normal", async () => {
    mock.load.mockResolvedValue(state({ feed: 1, friend_requests: 1 }));
    mount();
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#2"));
    mock.load.mockResolvedValue(state({ friend_requests: 1 }));
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#1"));
    mock.load.mockResolvedValue(state({}));
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    await waitFor(() => expect(icon()).toBe("/favicon.png"));
  });
  it("recalculates when a switch changes and when marking read refreshes social data", async () => {
    mock.load.mockResolvedValue(state({ competitions: 1 }));
    const { client } = mount();
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#1"));
    mock.load.mockResolvedValue(state({ competitions: 1 }, { competitions: false }));
    await client.invalidateQueries({ queryKey: ["social", "user-a", 1] });
    await waitFor(() => expect(icon()).toBe("/favicon.png"));
  });
  it("returns to normal on logout and never shows a previous account's state", async () => {
    mock.load.mockResolvedValue(state({ messages: 4 }));
    const view = mount();
    await waitFor(() => expect(icon()).toBe("red:/favicon.png#4"));
    mock.load.mockReturnValue(new Promise(() => undefined));
    mock.id = "user-b";
    mock.revision = 2;
    view.rerender();
    await waitFor(() => expect(icon()).toBe("/favicon.png"));
    mock.id = null;
    mock.revision = 3;
    view.rerender();
    expect(icon()).toBe("/favicon.png");
    expect(mock.load).toHaveBeenCalledTimes(2);
  });
});
