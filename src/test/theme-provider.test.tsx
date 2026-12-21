import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  path: "/",
  id: null as string | null,
  read: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useRouterState: () => mock.path }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: mock.id, revision: 1 }),
}));
vi.mock("@/lib/themes.functions", () => ({ getUserTheme: mock.read, saveUserTheme: mock.save }));
import { ThemeIcon, ThemeProvider } from "@/components/theme/theme-provider";
const initial = {
  defaults: { public: "dark" as const, application: "dark" as const },
  available: true,
  personal: { public: null, application: null },
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.path = "/";
  mock.id = null;
  mock.read.mockResolvedValue({ theme: "dark" });
  mock.save.mockResolvedValue({ saved: true });
  document.documentElement.className = "dark";
});
afterEach(cleanup);
describe("central theme controls", () => {
  it("switches icons and retains a guest selection between public pages and Chatrooms", () => {
    const view = render(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Switch to Light Mode" }));
    expect(screen.getByRole("button", { name: "Switch to Dark Mode" })).toBeVisible();
    expect(document.documentElement.dataset["yaarzoAppearance"]).toBe("light");
    expect(document.cookie).toContain("yz_theme_public=light");
    mock.path = "/chatroom";
    view.rerender(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Switch to Dark Mode" })).toBeVisible();
    mock.path = "/";
    view.rerender(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Switch to Dark Mode" })).toBeVisible();
    expect(mock.save).not.toHaveBeenCalled();
  });
  it("loads and saves the verified account preference through the secure service", async () => {
    mock.id = "user-a";
    mock.path = "/chatroom";
    mock.read.mockResolvedValue({ theme: "light" });
    render(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Switch to Dark Mode" }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledWith({ data: "dark" }));
    expect(screen.getByRole("button", { name: "Switch to Light Mode" })).toBeVisible();
    expect(document.documentElement.dataset["yaarzoAppearance"]).toBe("dark");
  });
  it("does not apply a previous account's late preference response", async () => {
    let finish: ((v: { theme: string }) => void) | undefined;
    mock.id = "user-a";
    mock.path = "/chatroom";
    mock.read
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue({ theme: "dark" });
    const view = render(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    mock.id = "user-b";
    view.rerender(
      <ThemeProvider initial={initial}>
        <ThemeIcon />
      </ThemeProvider>,
    );
    await screen.findByRole("button", { name: "Switch to Light Mode" });
    finish?.({ theme: "light" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Switch to Light Mode" })).toBeVisible(),
    );
  });
});
