import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  id: "admin" as string | null,
  load: vi.fn(),
  save: vi.fn(),
  defaults: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: mock.id, revision: 1 }),
}));
vi.mock("@/lib/themes.functions", () => ({
  getAdminThemeDefaults: mock.load,
  saveAdminThemeDefaults: mock.save,
}));
vi.mock("@/components/theme/theme-provider", () => ({
  useTheme: () => ({ setDefaults: mock.defaults }),
}));
import { ThemeSettings } from "@/components/admin/theme-settings";
function open() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ThemeSettings />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.id = "admin";
  mock.load.mockResolvedValue({
    available: true,
    defaults: { public: "dark", application: "dark" },
  });
  mock.save.mockResolvedValue({ saved: true, defaults: { public: "light", application: "dark" } });
});
afterEach(cleanup);
describe("theme defaults settings screen", () => {
  it("saves public and application defaults separately and acknowledges persistence", async () => {
    open();
    await screen.findByRole("button", { name: "Save default themes" });
    const group = screen.getByRole("group", { name: "Default Public Theme" });
    fireEvent.click(group.querySelector('input[type="radio"]')!);
    fireEvent.click(screen.getByRole("button", { name: "Save default themes" }));
    await waitFor(() =>
      expect(mock.save).toHaveBeenCalledWith({ data: { public: "light", application: "dark" } }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Default themes saved");
    expect(mock.defaults).toHaveBeenCalledWith({ public: "light", application: "dark" });
  });
  it("withholds configuration from signed-out visitors", () => {
    mock.id = null;
    open();
    expect(screen.queryByRole("button", { name: "Save default themes" })).toBeNull();
    expect(mock.load).not.toHaveBeenCalled();
  });
});
