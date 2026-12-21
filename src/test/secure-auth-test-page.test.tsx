import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SecureAuthTestPage from "@/components/dev/secure-auth-test-page";
const mocks = vi.hoisted(() => ({ revision: 0, getSession: vi.fn() }));
vi.mock("@/components/chat/auth-state", () => ({
  useChatAuthState: () => ({ revision: mocks.revision }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession.mockImplementation(async () => ({
        data: {
          session: {
            user: { id: "11111111-1111-4111-8111-111111111111" },
            access_token: "fixture.header.signature",
          },
        },
        error: null,
      })),
    },
  },
}));
class Socket {
  static instances: Socket[] = [];
  readyState = 1;
  onopen = null;
  onmessage = null;
  onerror = null;
  onclose = null;
  close = vi.fn();
  send = vi.fn();
  constructor() {
    Socket.instances.push(this);
  }
}
beforeEach(() => {
  mocks.getSession.mockReset().mockResolvedValue({
    data: {
      session: {
        user: { id: "11111111-1111-4111-8111-111111111111" },
        access_token: "fixture.header.signature",
      },
    },
    error: null,
  });
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  Socket.instances = [];
  mocks.revision = 0;
});
it("closes the test on shared logout/account revision and on unmount", async () => {
  vi.stubGlobal("WebSocket", Socket);
  const view = render(<SecureAuthTestPage />);
  fireEvent.click(screen.getByRole("button", { name: "Start authentication test" }));
  await waitFor(() => expect(Socket.instances).toHaveLength(1));
  const first = Socket.instances[0];
  mocks.revision = 1;
  act(() => view.rerender(<SecureAuthTestPage />));
  expect(first?.close).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Start authentication test" }));
  await waitFor(() => expect(Socket.instances).toHaveLength(2));
  view.unmount();
  expect(Socket.instances[1]?.close).toHaveBeenCalledOnce();
});
it("never starts the diagnostic outside development", async () => {
  vi.stubEnv("DEV", false);
  vi.stubGlobal("WebSocket", Socket);
  render(<SecureAuthTestPage />);
  fireEvent.click(screen.getByRole("button", { name: "Start authentication test" }));
  await act(async () => {
    await Promise.resolve();
  });
  expect(Socket.instances).toHaveLength(0);
});
it("blocks the route in production", async () => {
  vi.stubEnv("DEV", false);
  const { Route } = await import("@/routes/dev.secure-auth-test");
  expect(() => Route.options.beforeLoad?.({} as never)).toThrow();
});

it("blocks the chatroom diagnostic route in production", async () => {
  vi.stubEnv("DEV", false);
  const { Route } = await import("@/routes/chatroom_.dev.secure-auth-test");
  expect(() => Route.options.beforeLoad?.({} as never)).toThrow();
});
it("redirects the original development URL to the exact chatroom diagnostic URL", async () => {
  vi.stubEnv("DEV", true);
  const { Route } = await import("@/routes/dev.secure-auth-test");
  try {
    Route.options.beforeLoad?.({} as never);
    throw new Error("Expected redirect");
  } catch (error) {
    expect(error).toMatchObject({
      options: { to: "/chatroom/dev/secure-auth-test", replace: true, statusCode: 301 },
    });
  }
});
it("reads the existing signed-in Supabase session before opening the diagnostic", async () => {
  vi.stubEnv("DEV", true);
  vi.stubGlobal("WebSocket", Socket);
  mocks.getSession.mockClear();
  render(<SecureAuthTestPage />);
  fireEvent.click(screen.getByRole("button", { name: "Start authentication test" }));
  await waitFor(() => expect(Socket.instances).toHaveLength(1));
  expect(mocks.getSession).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("status")).toHaveTextContent("Authentication: pending");
});

it("renders signed-out session guidance without starting a socket", async () => {
  vi.stubGlobal("WebSocket", Socket);
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  render(<SecureAuthTestPage />);
  expect(
    screen.getByRole("heading", { name: "Secure WebSocket authentication test" }),
  ).toBeVisible();
  await waitFor(() => expect(screen.getByText(/Session: Signed out/)).toBeVisible());
  expect(Socket.instances).toHaveLength(0);
});
it("shows signed-in readiness without sending or displaying the token", async () => {
  vi.stubGlobal("WebSocket", Socket);
  render(<SecureAuthTestPage />);
  await waitFor(() => expect(screen.getByText(/Session: Signed in/)).toBeVisible());
  expect(Socket.instances).toHaveLength(0);
  expect(document.body.textContent).not.toContain("fixture.header.signature");
});
it("shows safe actionable session errors", async () => {
  mocks.getSession.mockRejectedValue(new Error("private provider detail"));
  render(<SecureAuthTestPage />);
  await waitFor(() => expect(screen.getByText(/Session could not be read/)).toBeVisible());
  expect(document.body.textContent).not.toContain("private provider detail");
});
it("keeps waiting for a slow session check and shows its late answer", async () => {
  vi.useFakeTimers();
  let complete: ((result: { data: { session: null }; error: null }) => void) | undefined;
  mocks.getSession.mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  render(<SecureAuthTestPage />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(screen.getByText(/Still checking the current session/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Start authentication test" })).toBeVisible();
  await act(async () => {
    complete?.({ data: { session: null }, error: null });
  });
  expect(screen.getByText(/Session: Signed out/)).toBeVisible();
});
it("checks the session again on request", async () => {
  mocks.getSession.mockRejectedValueOnce(new Error("private provider detail"));
  render(<SecureAuthTestPage />);
  await waitFor(() => expect(screen.getByText(/Session could not be read/)).toBeVisible());
  fireEvent.click(screen.getByRole("button", { name: "Check session again" }));
  await waitFor(() => expect(screen.getByText(/Session: Signed in/)).toBeVisible());
});
it("stays visible inside a hidden ancestor before styles load", () => {
  render(
    <div style={{ visibility: "hidden" }}>
      <SecureAuthTestPage />
    </div>,
  );
  expect(screen.getByRole("main")).toHaveStyle({ visibility: "visible" });
});
it("ignores a previous identity's late session status", async () => {
  let complete: ((result: { data: { session: null }; error: null }) => void) | undefined;
  mocks.getSession.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const view = render(<SecureAuthTestPage />);
  mocks.revision = 1;
  view.rerender(<SecureAuthTestPage />);
  await waitFor(() => expect(screen.getByText(/Session: Signed in/)).toBeVisible());
  await act(async () => {
    complete?.({ data: { session: null }, error: null });
  });
  expect(screen.getByText(/Session: Signed in/)).toBeVisible();
});
