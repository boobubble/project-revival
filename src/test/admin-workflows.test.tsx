vi.mock("@/components/ai-chatroom/workspace", () => ({ AiChatroomWorkspace: () => null }));
vi.mock("@/components/ai-social/workspace", () => ({ AiSocialWorkspace: () => null }));
vi.mock("@/lib/auth/guest-conversion.functions", () => ({ completeGuestConversion: vi.fn(async () => ({ linked: false })) }));
vi.mock("@/lib/social/dashboard-visibility.functions", () => ({ loadDashboardVisibility: vi.fn(async () => ({ group: true, radio: true, competition: true, highlights: true, community: true })), saveDashboardVisibility: vi.fn() }));
vi.mock("@/lib/social/radio.functions", () => ({
  listRadioStations: vi.fn(async () => []),
  saveRadioStation: vi.fn(),
}));
vi.mock("@/lib/auth/passwordless.functions", () => ({
  createPasswordlessAccount: vi.fn(),
  completeSignupPicture: vi.fn(),
}));
vi.mock("@/lib/auth/identity.functions", () => ({
  checkOwnUsername: vi.fn(async () => ({ available: true })),
}));
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ load: vi.fn(), change: vi.fn() }));
vi.mock("@/components/chat/chat-theme-context", () => ({
  useChatTheme: () => ({ theme: "boobubble_default_chat" }),
}));
vi.mock("@/components/chat/chat-tools", () => ({ ProfileSettings: () => null }));
vi.mock("@/components/notifications/notification-settings", () => ({
  NotificationSettings: () => null,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat/profile-image.functions", () => ({
  uploadProfileImage: vi.fn(),
  clearProfileImage: vi.fn(),
  getMyProfileImages: vi.fn(async () => ({ ok: true, data: { avatar: null, cover: null } })),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: "11111111-1111-4111-8111-111111111111", revision: 1 }),
}));
vi.mock("@/lib/social/admin.functions", () => ({
  getAdminWorkspace: mocks.load,
  adminAction: mocks.change,
}));
vi.mock("@/lib/social/social.functions", () => ({ getSocialPage: vi.fn(), changeSocial: vi.fn() }));
vi.mock("@/lib/social/competition-rewards.functions", () => ({
  configureCompetitionRewards: vi.fn(),
  finalizeCompetition: vi.fn(),
}));
vi.mock("@/lib/chat/chat.functions", () => ({
  endChatPresence: async () => ({ ok: true, data: null }),
  listOfflineChatMembers: async () => ({ ok: true, data: [] }),
  saveChatProfile: vi.fn(),
}));
vi.mock("@/components/chat/room-manager", () => ({ RoomManager: () => null }));
vi.mock("@/components/social/admin-catalog", () => ({ AdminCatalog: () => null }));
vi.mock("@/components/seo/seo-admin-workspace", () => ({ SeoAdminWorkspace: () => null }));
vi.mock("@/lib/branding.functions", () => ({
  getBrandingAccess: vi.fn(),
  saveAdminLogo: vi.fn(),
  resetAdminLogo: vi.fn(),
}));
vi.mock("@/lib/favicon.functions", () => ({
  getAdminFavicon: vi.fn(),
  saveAdminFavicon: vi.fn(),
  resetAdminFavicon: vi.fn(),
}));
vi.mock("@/lib/social-login.functions", () => ({ getAdminSocialLogin: vi.fn() }));
vi.mock("@/lib/themes.functions", () => ({
  getAdminThemeDefaults: vi.fn(),
  saveAdminThemeDefaults: vi.fn(),
  getUserTheme: vi.fn(),
  saveUserTheme: vi.fn(),
}));
vi.mock("@/components/seo-studio/studio", () => ({ SeoStudio: () => null }));
import { AdminWorkbench } from "@/components/social/admin-workspace";

function open() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AdminWorkbench section="staff" />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue({ ready: true, message: null, rows: [], stats: {}, hasMore: false });
});
afterEach(cleanup);
describe("admin role form preparation", () => {
  it("requests staff search from the server and resets pagination", async () => {
    mocks.load.mockResolvedValue({
      ready: true,
      message: null,
      rows: [
        {
          id: "one",
          name: "Alice",
          status: "admin",
          detail: "Global role",
          createdAt: "2026-12-03T00:00:00Z",
        },
        {
          id: "two",
          name: "Bob",
          status: "moderator",
          detail: "Global role",
          createdAt: "2026-12-03T00:00:00Z",
        },
      ],
      stats: {},
      hasMore: true,
    });
    open();
    await screen.findByText("Alice");
    fireEvent.change(screen.getByLabelText("Search records"), {
      target: { value: "moderator" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(mocks.load).toHaveBeenLastCalledWith({
        data: { section: "staff", search: "moderator", page: 0, filter: "all" },
      }),
    );
  });
  it("rejects invalid users before calling a role service", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Manage global role" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Selected user ID"), {
      target: { value: "bad" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm role change" }));
    expect(mocks.change).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Choose a valid user.");
  });
  it("preserves the selected user and retry key when the role service is unavailable", async () => {
    mocks.change.mockResolvedValue({ ok: false, error: "Role service awaits approval." });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Manage global role" }));
    const dialog = screen.getByRole("dialog");
    const user = "22222222-2222-4222-8222-222222222222";
    fireEvent.change(within(dialog).getByLabelText("Selected user ID"), {
      target: { value: user },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm role change" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Role service awaits approval.",
    );
    expect(within(dialog).getByLabelText("Selected user ID")).toHaveValue(user);
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm role change" }));
    await waitFor(() => expect(mocks.change).toHaveBeenCalledTimes(2));
    expect(mocks.change.mock.calls[0]?.[0].data.requestId).toBe(
      mocks.change.mock.calls[1]?.[0].data.requestId,
    );
    expect(screen.queryByText("Change saved.")).toBeNull();
  });
  it("keeps role changes disabled when workspace access is unavailable", async () => {
    mocks.load.mockResolvedValue({
      ready: false,
      message: "Administrator access is required.",
      rows: [],
      stats: {},
      hasMore: false,
    });
    open();
    expect(await screen.findByRole("button", { name: "Manage global role" })).toBeDisabled();
    expect(mocks.change).not.toHaveBeenCalled();
  });
});
