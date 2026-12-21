import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ revision: 1, settings: vi.fn(), audit: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: () => React.ReactNode }) => ({ options }),
}));
vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({ revision: mock.revision }),
}));
vi.mock("@/lib/chat/chat-settings.functions", () => ({
  getChatAdminSettings: mock.settings,
  listChatSettingsAudit: mock.audit,
  updateChatAdminSettings: vi.fn(),
  setChatRoomGuestAccess: vi.fn(),
}));
import { Route } from "@/routes/admin/chat-settings";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("administrative session isolation", () => {
  it("removes the previous account's cached settings and audit history on session change", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["admin", "chat-settings", 1], {
      ok: true,
      data: { private: "old-account" },
    });
    client.setQueryData(["admin", "chat-settings", 1, "audit"], {
      ok: true,
      data: [{ setting: "private-history" }],
    });
    mock.revision = 2;
    mock.settings.mockRejectedValue(new Error("Unauthorized"));
    const Page = Route.options.component;
    if (!Page) throw new Error("Missing settings page");
    render(
      <QueryClientProvider client={client}>
        <Page />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(mock.settings).toHaveBeenCalled());
    expect(client.getQueryData(["admin", "chat-settings", 1])).toBeUndefined();
    expect(client.getQueryData(["admin", "chat-settings", 1, "audit"])).toBeUndefined();
    expect(
      (screen.getByLabelText("Guest session length (hours)") as HTMLInputElement).disabled,
    ).toBe(true);
    expect(mock.audit).not.toHaveBeenCalled();
    await act(async () => {});
  });
});
